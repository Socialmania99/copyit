package app.copyit.android

import android.annotation.SuppressLint
import android.content.Context
import android.graphics.Rect
import android.hardware.display.DisplayManager
import android.hardware.display.VirtualDisplay
import android.media.*
import android.media.projection.MediaProjection
import android.os.Build
import android.os.SystemClock
import android.view.Surface
import java.io.File
import java.util.concurrent.LinkedBlockingQueue
import java.util.concurrent.atomic.AtomicBoolean

/** Screen recorder: screen (full or cropped) -> H.264, phone audio and / or mic -> AAC, both into one MP4.
 *  System audio uses Android's audio-playback capture (Android 10+); apps may opt out of it, then they are silent. */
class Recorder(private val c: Context, private val proj: MediaProjection, private val file: File, private val srcW: Int, private val srcH: Int, private val dpi: Int,
               private val crop: Rect?, private val fps: Int, private val bitrate: Int, private val maxLong: Int, private val sys: Boolean, private val mic: Boolean) {
    private var venc: MediaCodec? = null; private var aenc: MediaCodec? = null
    private var mux: MediaMuxer? = null; private var vd: VirtualDisplay? = null; private var gl: GlCrop? = null
    private var vTrack = -1; private var aTrack = -1; private var muxStarted = false
    private val wantAudio = sys || mic
    private val lock = Object()
    private class Pending(val track: Int, val data: ByteArray, val info: MediaCodec.BufferInfo)
    private val pending = ArrayList<Pending>()
    private val running = AtomicBoolean(false)
    @Volatile private var paused = false
    private var pausedAt = 0L; private var pausedTotalUs = 0L
    private var base = 0L
    private var vThread: Thread? = null; private var aThread: Thread? = null
    val outW: Int; val outH: Int
    @Volatile var startedAtMs = 0L; @Volatile var elapsedMs = 0L
    @Volatile var error: String? = null

    init {
        val w0 = crop?.width() ?: srcW; val h0 = crop?.height() ?: srcH
        val k = minOf(1f, maxLong.toFloat() / maxOf(w0, h0))
        outW = ((w0 * k).toInt() / 2 * 2).coerceAtLeast(16); outH = ((h0 * k).toInt() / 2 * 2).coerceAtLeast(16)
    }

    @SuppressLint("MissingPermission")
    fun start() {
        base = System.nanoTime() / 1000
        val vf = MediaFormat.createVideoFormat(MediaFormat.MIMETYPE_VIDEO_AVC, outW, outH).apply {
            setInteger(MediaFormat.KEY_COLOR_FORMAT, MediaCodecInfo.CodecCapabilities.COLOR_FormatSurface)
            setInteger(MediaFormat.KEY_BIT_RATE, bitrate); setInteger(MediaFormat.KEY_FRAME_RATE, fps); setInteger(MediaFormat.KEY_I_FRAME_INTERVAL, 2)
            setLong(MediaFormat.KEY_REPEAT_PREVIOUS_FRAME_AFTER, 500_000L)   // a still screen still produces frames
        }
        val ve = MediaCodec.createEncoderByType(MediaFormat.MIMETYPE_VIDEO_AVC); ve.configure(vf, null, null, MediaCodec.CONFIGURE_FLAG_ENCODE); venc = ve
        val inSurface: Surface = ve.createInputSurface()
        mux = MediaMuxer(file.absolutePath, MediaMuxer.OutputFormat.MUXER_OUTPUT_MPEG_4)
        val target: Surface = if (crop != null) { val g = GlCrop(inSurface, outW, outH, srcW, srcH, crop); gl = g; g.start() } else inSurface
        ve.start()
        vd = proj.createVirtualDisplay("copyit-rec", if (crop != null) srcW else outW, if (crop != null) srcH else outH, dpi, DisplayManager.VIRTUAL_DISPLAY_FLAG_AUTO_MIRROR, target, null, null)
        running.set(true); startedAtMs = SystemClock.elapsedRealtime()
        vThread = Thread({ drainVideo() }, "copyit-venc").also { it.start() }
        if (wantAudio) {
            val af = MediaFormat.createAudioFormat(MediaFormat.MIMETYPE_AUDIO_AAC, RATE, 1).apply {
                setInteger(MediaFormat.KEY_AAC_PROFILE, MediaCodecInfo.CodecProfileLevel.AACObjectLC); setInteger(MediaFormat.KEY_BIT_RATE, 128_000); setInteger(MediaFormat.KEY_MAX_INPUT_SIZE, 16384)
            }
            val ae = MediaCodec.createEncoderByType(MediaFormat.MIMETYPE_AUDIO_AAC); ae.configure(af, null, null, MediaCodec.CONFIGURE_FLAG_ENCODE); ae.start(); aenc = ae
            aThread = Thread({ audioLoop() }, "copyit-aenc").also { it.start() }
        }
    }

    private fun usNow() = System.nanoTime() / 1000 - base - pausedTotalUs

    private fun write(track: Int, buf: java.nio.ByteBuffer, info: MediaCodec.BufferInfo) {
        synchronized(lock) {
            if (!muxStarted) { val d = ByteArray(info.size); buf.position(info.offset); buf.limit(info.offset + info.size); buf.get(d); pending.add(Pending(track, d, MediaCodec.BufferInfo().also { it.set(0, info.size, info.presentationTimeUs, info.flags) })); return }
            buf.position(info.offset); buf.limit(info.offset + info.size); mux!!.writeSampleData(track, buf, info)
        }
    }
    private fun tryStartMux() {
        synchronized(lock) {
            if (muxStarted || vTrack < 0 || (wantAudio && aTrack < 0)) return
            mux!!.start(); muxStarted = true
            for (p in pending) mux!!.writeSampleData(p.track, java.nio.ByteBuffer.wrap(p.data), p.info)
            pending.clear()
        }
    }

    private fun drainVideo() {
        val e = venc ?: return; val info = MediaCodec.BufferInfo()
        try {
            while (true) {
                val i = e.dequeueOutputBuffer(info, 10_000)
                when {
                    i == MediaCodec.INFO_OUTPUT_FORMAT_CHANGED -> { vTrack = mux!!.addTrack(e.outputFormat); tryStartMux() }
                    i >= 0 -> {
                        val buf = e.getOutputBuffer(i)!!
                        if (info.flags and MediaCodec.BUFFER_FLAG_CODEC_CONFIG != 0) info.size = 0
                        if (info.size > 0 && vTrack >= 0 && !paused) {
                            val pts = info.presentationTimeUs - base - pausedTotalUs
                            if (pts >= 0) { info.presentationTimeUs = pts; write(vTrack, buf, info) }
                        }
                        e.releaseOutputBuffer(i, false)
                        if (info.flags and MediaCodec.BUFFER_FLAG_END_OF_STREAM != 0) break
                    }
                }
            }
        } catch (ex: Exception) { error = ex.message }
    }

    @SuppressLint("MissingPermission")
    private fun audioLoop() {
        val e = aenc ?: return
        val fmt = AudioFormat.Builder().setEncoding(AudioFormat.ENCODING_PCM_16BIT).setSampleRate(RATE).setChannelMask(AudioFormat.CHANNEL_IN_MONO).build()
        val min = AudioRecord.getMinBufferSize(RATE, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT).coerceAtLeast(4096)
        var m: AudioRecord? = null; var s: AudioRecord? = null
        try {
            if (mic) m = AudioRecord.Builder().setAudioSource(MediaRecorder.AudioSource.MIC).setAudioFormat(fmt).setBufferSizeInBytes(min * 2).build().also { it.startRecording() }
            if (sys && Build.VERSION.SDK_INT >= 29) s = AudioRecord.Builder().setAudioFormat(fmt).setBufferSizeInBytes(min * 2)
                .setAudioPlaybackCaptureConfig(AudioPlaybackCaptureConfiguration.Builder(proj).addMatchingUsage(AudioAttributes.USAGE_MEDIA).addMatchingUsage(AudioAttributes.USAGE_GAME).addMatchingUsage(AudioAttributes.USAGE_UNKNOWN).build()).build().also { it.startRecording() }
        } catch (ex: Exception) { error = "Sound could not start: " + (ex.message ?: "") }
        val info = MediaCodec.BufferInfo(); val a = ShortArray(2048); val b = ShortArray(2048); var samples = 0L; var startUs = -1L
        fun drain(eos: Boolean) {
            while (true) {
                val i = e.dequeueOutputBuffer(info, if (eos) 10_000 else 0)
                when {
                    i == MediaCodec.INFO_OUTPUT_FORMAT_CHANGED -> { aTrack = mux!!.addTrack(e.outputFormat); tryStartMux() }
                    i >= 0 -> {
                        val buf = e.getOutputBuffer(i)!!
                        if (info.flags and MediaCodec.BUFFER_FLAG_CODEC_CONFIG != 0) info.size = 0
                        if (info.size > 0 && aTrack >= 0) write(aTrack, buf, info)
                        e.releaseOutputBuffer(i, false)
                        if (info.flags and MediaCodec.BUFFER_FLAG_END_OF_STREAM != 0) return
                    }
                    else -> if (!eos) return
                }
            }
        }
        try {
            while (running.get()) {
                val nm = m?.read(a, 0, a.size) ?: 0; val ns = s?.read(b, 0, b.size) ?: 0
                val n = maxOf(nm, ns); if (n <= 0) { Thread.sleep(5); continue }
                for (k in 0 until n) { val x = (if (k < nm) a[k].toInt() else 0) + (if (k < ns) b[k].toInt() else 0); a[k] = x.coerceIn(-32768, 32767).toShort() }
                if (paused) continue
                if (startUs < 0) startUs = usNow()
                val idx = e.dequeueInputBuffer(10_000); if (idx < 0) { drain(false); continue }
                val ib = e.getInputBuffer(idx)!!; ib.clear(); for (k in 0 until n) ib.putShort(a[k])
                e.queueInputBuffer(idx, 0, n * 2, startUs + samples * 1_000_000L / RATE, 0); samples += n
                drain(false)
            }
            var idx = -1; while (idx < 0) idx = e.dequeueInputBuffer(10_000)
            e.queueInputBuffer(idx, 0, 0, startUs.coerceAtLeast(0) + samples * 1_000_000L / RATE, MediaCodec.BUFFER_FLAG_END_OF_STREAM); drain(true)
        } catch (ex: Exception) { error = ex.message } finally { try { m?.stop(); m?.release() } catch (_: Exception) { }; try { s?.stop(); s?.release() } catch (_: Exception) { } }
    }

    fun pause() { if (!paused) { paused = true; pausedAt = System.nanoTime() / 1000; elapsedMs = SystemClock.elapsedRealtime() - startedAtMs } }
    fun resume() { if (paused) { pausedTotalUs += System.nanoTime() / 1000 - pausedAt; paused = false } }
    fun isPaused() = paused
    fun elapsed(): Long = if (paused) elapsedMs else SystemClock.elapsedRealtime() - startedAtMs - pausedTotalUs / 1000

    /** Stops and finishes the file. Returns true when the MP4 is playable. */
    fun stop(): Boolean {
        running.set(false)
        try { venc?.signalEndOfInputStream() } catch (_: Exception) { }
        vThread?.join(4000); aThread?.join(4000)
        try { vd?.release() } catch (_: Exception) { }
        try { gl?.release() } catch (_: Exception) { }
        try { venc?.stop(); venc?.release() } catch (_: Exception) { }
        try { aenc?.stop(); aenc?.release() } catch (_: Exception) { }
        var ok = false
        try { synchronized(lock) { if (muxStarted) { mux?.stop(); ok = true } }; mux?.release() } catch (_: Exception) { ok = false }
        return ok && file.length() > 0
    }
    companion object { const val RATE = 44100 }
}

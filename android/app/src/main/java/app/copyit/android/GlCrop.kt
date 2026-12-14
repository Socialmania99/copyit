package app.copyit.android

import android.graphics.Rect
import android.graphics.SurfaceTexture
import android.opengl.*
import android.os.Handler
import android.os.HandlerThread
import android.view.Surface
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.util.concurrent.CountDownLatch

/** Draws only a part of the screen into the encoder (region recording). The screen goes in as a texture, a cropped quad comes out. */
class GlCrop(private val out: Surface, private val outW: Int, private val outH: Int, private val srcW: Int, private val srcH: Int, private val crop: Rect) {
    private val th = HandlerThread("copyit-gl").also { it.start() }
    private val h = Handler(th.looper)
    private var dpy: EGLDisplay = EGL14.EGL_NO_DISPLAY; private var ctx: EGLContext = EGL14.EGL_NO_CONTEXT; private var surf: EGLSurface = EGL14.EGL_NO_SURFACE
    private var tex = 0; private var prog = 0; private var aPos = 0; private var aTex = 0; private var uMat = 0
    private lateinit var st: SurfaceTexture
    lateinit var input: Surface
    private val mat = FloatArray(16)
    private val quad: java.nio.FloatBuffer

    init {
        val u0 = crop.left.toFloat() / srcW; val u1 = crop.right.toFloat() / srcW
        val v0 = 1f - crop.bottom.toFloat() / srcH; val v1 = 1f - crop.top.toFloat() / srcH
        val d = floatArrayOf(-1f, -1f, u0, v0, 1f, -1f, u1, v0, -1f, 1f, u0, v1, 1f, 1f, u1, v1)
        quad = ByteBuffer.allocateDirect(d.size * 4).order(ByteOrder.nativeOrder()).asFloatBuffer().put(d).also { it.position(0) }
    }

    /** Sets everything up on the GL thread and returns the Surface the virtual display should draw into. */
    fun start(): Surface {
        val l = CountDownLatch(1)
        h.post {
            dpy = EGL14.eglGetDisplay(EGL14.EGL_DEFAULT_DISPLAY); val v = IntArray(2); EGL14.eglInitialize(dpy, v, 0, v, 1)
            val cfgAttr = intArrayOf(EGL14.EGL_RED_SIZE, 8, EGL14.EGL_GREEN_SIZE, 8, EGL14.EGL_BLUE_SIZE, 8, EGL14.EGL_RENDERABLE_TYPE, EGL14.EGL_OPENGL_ES2_BIT, 0x3142, 1, EGL14.EGL_NONE)
            val cfgs = arrayOfNulls<EGLConfig>(1); val n = IntArray(1); EGL14.eglChooseConfig(dpy, cfgAttr, 0, cfgs, 0, 1, n, 0)
            ctx = EGL14.eglCreateContext(dpy, cfgs[0], EGL14.EGL_NO_CONTEXT, intArrayOf(EGL14.EGL_CONTEXT_CLIENT_VERSION, 2, EGL14.EGL_NONE), 0)
            surf = EGL14.eglCreateWindowSurface(dpy, cfgs[0], out, intArrayOf(EGL14.EGL_NONE), 0)
            EGL14.eglMakeCurrent(dpy, surf, surf, ctx)
            val t = IntArray(1); GLES20.glGenTextures(1, t, 0); tex = t[0]
            GLES20.glBindTexture(GLES11Ext.GL_TEXTURE_EXTERNAL_OES, tex)
            GLES20.glTexParameteri(GLES11Ext.GL_TEXTURE_EXTERNAL_OES, GLES20.GL_TEXTURE_MIN_FILTER, GLES20.GL_LINEAR)
            GLES20.glTexParameteri(GLES11Ext.GL_TEXTURE_EXTERNAL_OES, GLES20.GL_TEXTURE_MAG_FILTER, GLES20.GL_LINEAR)
            GLES20.glTexParameteri(GLES11Ext.GL_TEXTURE_EXTERNAL_OES, GLES20.GL_TEXTURE_WRAP_S, GLES20.GL_CLAMP_TO_EDGE)
            GLES20.glTexParameteri(GLES11Ext.GL_TEXTURE_EXTERNAL_OES, GLES20.GL_TEXTURE_WRAP_T, GLES20.GL_CLAMP_TO_EDGE)
            prog = program("attribute vec4 aPos;attribute vec2 aTex;uniform mat4 uMat;varying vec2 vTex;void main(){gl_Position=aPos;vTex=(uMat*vec4(aTex,0.0,1.0)).xy;}",
                "#extension GL_OES_EGL_image_external : require\nprecision mediump float;varying vec2 vTex;uniform samplerExternalOES s;void main(){gl_FragColor=texture2D(s,vTex);}")
            aPos = GLES20.glGetAttribLocation(prog, "aPos"); aTex = GLES20.glGetAttribLocation(prog, "aTex"); uMat = GLES20.glGetUniformLocation(prog, "uMat")
            st = SurfaceTexture(tex); st.setDefaultBufferSize(srcW, srcH); input = Surface(st)
            st.setOnFrameAvailableListener({ draw() }, h)
            l.countDown()
        }
        l.await(); return input
    }
    private fun draw() {
        try {
            st.updateTexImage(); st.getTransformMatrix(mat)
            GLES20.glViewport(0, 0, outW, outH)
            GLES20.glUseProgram(prog); GLES20.glActiveTexture(GLES20.GL_TEXTURE0); GLES20.glBindTexture(GLES11Ext.GL_TEXTURE_EXTERNAL_OES, tex)
            GLES20.glUniformMatrix4fv(uMat, 1, false, mat, 0)
            quad.position(0); GLES20.glVertexAttribPointer(aPos, 2, GLES20.GL_FLOAT, false, 16, quad); GLES20.glEnableVertexAttribArray(aPos)
            quad.position(2); GLES20.glVertexAttribPointer(aTex, 2, GLES20.GL_FLOAT, false, 16, quad); GLES20.glEnableVertexAttribArray(aTex)
            GLES20.glDrawArrays(GLES20.GL_TRIANGLE_STRIP, 0, 4)
            EGLExt.eglPresentationTimeANDROID(dpy, surf, st.timestamp); EGL14.eglSwapBuffers(dpy, surf)
        } catch (_: Exception) { }
    }
    private fun program(vs: String, fs: String): Int {
        fun sh(t: Int, s: String) = GLES20.glCreateShader(t).also { GLES20.glShaderSource(it, s); GLES20.glCompileShader(it) }
        return GLES20.glCreateProgram().also { GLES20.glAttachShader(it, sh(GLES20.GL_VERTEX_SHADER, vs)); GLES20.glAttachShader(it, sh(GLES20.GL_FRAGMENT_SHADER, fs)); GLES20.glLinkProgram(it) }
    }
    fun release() {
        val l = CountDownLatch(1)
        h.post {
            try { st.setOnFrameAvailableListener(null); st.release(); input.release() } catch (_: Exception) { }
            try { EGL14.eglMakeCurrent(dpy, EGL14.EGL_NO_SURFACE, EGL14.EGL_NO_SURFACE, EGL14.EGL_NO_CONTEXT); EGL14.eglDestroySurface(dpy, surf); EGL14.eglDestroyContext(dpy, ctx); EGL14.eglTerminate(dpy) } catch (_: Exception) { }
            l.countDown()
        }
        l.await(); th.quitSafely()
    }
}

package app.copyit.android

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject
import java.io.File

/** chrome.storage.local replacement: one JSON file for settings and the clip list, one file per picture/video.
 *  Writes are atomic (temp file, then rename) and a .bak copy is kept, so a crash never loses the history. */
object Store {
    const val BLOB_PREFIX = "copyitBlob:"
    private lateinit var dir: File
    private lateinit var file: File
    private lateinit var blobs: File
    private var data = JSONObject()
    private val session = JSONObject()
    private var lastBak = 0L
    private val save = Runnable { flush() }

    @Synchronized fun init(c: Context) {
        if (::dir.isInitialized) return
        dir = File(c.filesDir, "copyit"); blobs = File(dir, "blobs"); blobs.mkdirs(); file = File(dir, "store.json")
        data = load()
    }
    private fun load(): JSONObject {
        for (f in listOf(file, File(file.path + ".bak"))) try { return JSONObject(f.readText()) } catch (_: Exception) { }
        return JSONObject()
    }
    private fun isBlob(k: String) = k.startsWith(BLOB_PREFIX)
    private fun blobFile(k: String) = File(blobs, k.removePrefix(BLOB_PREFIX).replace(Regex("[^\\w.-]"), "_").take(120) + ".dat")
    private fun area(a: String) = if (a == "session") session else data

    private fun keysOf(src: JSONObject, keys: Any?): Pair<List<String>, JSONObject?> = when (keys) {
        null, JSONObject.NULL -> src.keys().asSequence().toList() to null
        is String -> listOf(keys) to null
        is JSONArray -> (0 until keys.length()).map { keys.getString(it) } to null
        is JSONObject -> keys.keys().asSequence().toList() to keys
        else -> emptyList<String>() to null
    }

    @Synchronized fun get(a: String, keys: Any?): JSONObject {
        val src = area(a); val out = JSONObject(); val (list, defaults) = keysOf(src, keys)
        for (k in list) {
            if (a != "session" && isBlob(k)) {
                val f = blobFile(k)
                if (f.exists()) out.put(k, f.readText()) else if (defaults?.has(k) == true) out.put(k, defaults.get(k))
            } else if (src.has(k)) out.put(k, src.get(k))
            else if (defaults?.has(k) == true) out.put(k, defaults.get(k))
        }
        return out
    }
    @Synchronized fun set(a: String, items: JSONObject) {
        val src = area(a); val changes = JSONObject()
        for (k in items.keys()) {
            val v = items.get(k)
            if (a != "session" && isBlob(k)) { blobFile(k).writeText(v.toString()); changes.put(k, JSONObject().put("newValue", true)); continue }
            changes.put(k, JSONObject().put("oldValue", if (src.has(k)) src.get(k) else JSONObject.NULL).put("newValue", v))
            if (v == JSONObject.NULL) src.remove(k) else src.put(k, v)
        }
        done(a, changes)
    }
    @Synchronized fun remove(a: String, keys: Any?) {
        val src = area(a); val changes = JSONObject(); val (list, _) = keysOf(JSONObject(), keys)
        for (k in list) {
            if (a != "session" && isBlob(k)) { blobFile(k).delete(); changes.put(k, JSONObject().put("oldValue", true)); continue }
            if (src.has(k)) { changes.put(k, JSONObject().put("oldValue", src.get(k))); src.remove(k) }
        }
        done(a, changes)
    }
    @Synchronized fun clear(a: String) {
        val src = area(a); val changes = JSONObject()
        for (k in src.keys().asSequence().toList()) { changes.put(k, JSONObject().put("oldValue", src.get(k))); src.remove(k) }
        if (a != "session") blobs.listFiles()?.forEach { it.delete() }
        done(a, changes)
    }
    @Synchronized fun bytes(): Long = (if (file.exists()) file.length() else 0L) + (blobs.listFiles()?.sumOf { it.length() } ?: 0L)
    @Synchronized fun wipe() { data = JSONObject(); blobs.listFiles()?.forEach { it.delete() }; file.delete(); File(file.path + ".bak").delete(); File(dir, "inbox.json").delete(); Bus.emit("st:changed", JSONObject(), "local") }

    /** Current settings (the same object the web pages edit). */
    @Synchronized fun settings(): JSONObject = try { JSONObject(data.optJSONObject("copyitSettings")?.toString() ?: "{}") } catch (_: Exception) { JSONObject() }

    private fun done(a: String, changes: JSONObject) {
        if (changes.length() == 0) return
        if (a != "session") { ui.removeCallbacks(save); ui.postDelayed(save, 400) }
        Bus.emit("st:changed", changes, a)
        if (a == "local" && changes.has("copyitSettings")) Bus.emit("native:settings")
    }
    @Synchronized fun flush() {
        try {
            val tmp = File(dir, "store.json.tmp"); tmp.writeText(data.toString())
            val now = System.currentTimeMillis()
            if (file.exists() && now - lastBak > 60_000) { file.copyTo(File(file.path + ".bak"), true); lastBak = now }
            if (!tmp.renameTo(file)) { file.delete(); tmp.renameTo(file) }
        } catch (_: Exception) { }
    }
}

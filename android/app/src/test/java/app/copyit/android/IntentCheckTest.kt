package app.copyit.android

import android.content.Intent
import org.junit.Assert.*
import org.junit.Test

class IntentCheckTest {
    @Test fun textShare() {
        assertTrue(IntentCheck.allowed(Intent.ACTION_SEND, "text/plain", 5))
        assertFalse(IntentCheck.allowed(Intent.ACTION_SEND, "text/plain", 0))
        assertFalse(IntentCheck.allowed(Intent.ACTION_SEND, "text/plain", IntentCheck.MAX_TEXT + 1))
    }
    @Test fun imageShare() {
        assertTrue(IntentCheck.allowed(Intent.ACTION_SEND, "image/png", 0))
        assertFalse("svg can carry script", IntentCheck.allowed(Intent.ACTION_SEND, "image/svg+xml", 0))
    }
    @Test fun otherActionsAndTypes() {
        assertFalse(IntentCheck.allowed(Intent.ACTION_VIEW, "text/plain", 5))
        assertFalse(IntentCheck.allowed(Intent.ACTION_SEND, "application/zip", 5))
        assertFalse(IntentCheck.allowed(null, null, 5))
        assertTrue(IntentCheck.allowed(Intent.ACTION_PROCESS_TEXT, "text/plain", 3))
    }
}

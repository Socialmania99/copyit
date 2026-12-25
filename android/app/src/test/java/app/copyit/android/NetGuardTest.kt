package app.copyit.android

import org.junit.Assert.*
import org.junit.Test
import java.io.ByteArrayInputStream
import java.io.IOException
import java.net.InetAddress
import java.net.URL

class NetGuardTest {
    private fun ip(s: String) = InetAddress.getByName(s)   // literals only, no DNS

    @Test fun privateAddressesAreBlocked() {
        listOf("127.0.0.1", "127.9.9.9", "10.1.2.3", "172.16.0.1", "172.31.255.254", "192.168.1.1", "169.254.169.254",
            "0.0.0.0", "100.64.0.1", "::1", "fe80::1", "fc00::1", "fd12:3456::1").forEach { assertTrue(it, NetGuard.isPrivate(ip(it))) }
    }
    @Test fun publicAddressesPass() {
        listOf("8.8.8.8", "1.1.1.1", "172.15.0.1", "172.32.0.1", "93.184.216.34", "2606:4700:4700::1111").forEach { assertFalse(it, NetGuard.isPrivate(ip(it))) }
    }
    @Test fun urlRules() {
        val pub = { _: String -> arrayOf(ip("93.184.216.34")) }
        val priv = { _: String -> arrayOf(ip("10.0.0.5")) }
        assertNull(NetGuard.checkUrl(URL("https://example.com/a.png"), pub))
        assertNotNull(NetGuard.checkUrl(URL("http://example.com/a.png"), pub))
        assertNotNull(NetGuard.checkUrl(URL("https://user:pw@example.com/"), pub))
        assertNotNull(NetGuard.checkUrl(URL("https://localhost/"), pub))
        assertNotNull(NetGuard.checkUrl(URL("https://printer.local/"), pub))
        assertNotNull("DNS pointing inside the network", NetGuard.checkUrl(URL("https://evil.example/"), priv))
        assertNotNull(NetGuard.checkUrl(URL("https://192.168.0.1/"), { arrayOf(ip("192.168.0.1")) }))
    }
    @Test fun streamLimit() {
        assertEquals(10, NetGuard.readLimited(ByteArrayInputStream(ByteArray(10)), 10).size)
        try { NetGuard.readLimited(ByteArrayInputStream(ByteArray(11)), 10); fail("should throw") } catch (_: IOException) { }
        assertEquals(25L * 1024 * 1024, NetGuard.MAX_BYTES)
    }
}

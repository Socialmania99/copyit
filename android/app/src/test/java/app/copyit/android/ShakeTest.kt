package app.copyit.android

import org.junit.Assert.*
import org.junit.Test

class ShakeTest {
    private fun jolt(d: ShakeDetector, t: Long) = d.feed(0f, 0f, 9.81f * 3.2f, t)
    @Test fun threeHardJoltsStop() { var n = 0; val d = ShakeDetector({ n++ }); jolt(d, 0); jolt(d, 300); jolt(d, 600); assertEquals(1, n) }
    @Test fun twoJoltsAreNotEnough() { var n = 0; val d = ShakeDetector({ n++ }); jolt(d, 0); jolt(d, 300); assertEquals(0, n) }
    @Test fun slowJoltsDoNotCount() { var n = 0; val d = ShakeDetector({ n++ }); jolt(d, 0); jolt(d, 700); jolt(d, 1400); assertEquals(0, n) }
    @Test fun walkingDoesNotStop() { var n = 0; val d = ShakeDetector({ n++ }); for (i in 0 until 40) d.feed(0f, 0f, 9.81f * 1.4f, i * 100L); assertEquals(0, n) }
    @Test fun oneJoltIsNotCountedTwice() { var n = 0; val d = ShakeDetector({ n++ }); jolt(d, 0); jolt(d, 50); jolt(d, 100); assertEquals(0, n) }
    @Test fun resetsAfterShake() { var n = 0; val d = ShakeDetector({ n++ }); jolt(d, 0); jolt(d, 300); jolt(d, 600); jolt(d, 3000); jolt(d, 3300); assertEquals(1, n) }
}

class CamShapeTest {
    @Test fun unknownShapeFallsBack() { assertEquals("rect", CamShape.valid("star")); assertEquals("rect", CamShape.valid(null)) }
    @Test fun everyShapeHasASize() { for (s in CamShape.ALL) { val (w, h) = CamShape.size(s, 100); assertTrue(s, w > 0 && h > 0) } }
    @Test fun circleAndSquareAreSquare() { for (s in listOf("circle", "square", "squircle")) { val (w, h) = CamShape.size(s, 120); assertEquals(w, h) } }
    @Test fun portraitIsTallAndWideIsWide() { val (pw, ph) = CamShape.size("rect", 120); assertTrue(ph > pw); val (ww, wh) = CamShape.size("wide", 120); assertTrue(ww > wh) }
}

class DragCloseTest {
    private val w = 1080; private val h = 2340; private val d = 2.75f
    @Test fun bottomCentreCloses() { assertTrue(DragClose.inZone(w / 2f, h - 88f * d, w, h, d)) }
    @Test fun nearBottomCentreCloses() { assertTrue(DragClose.inZone(w / 2f + 100f, h - 150f, w, h, d)) }
    @Test fun middleOfScreenDoesNot() { assertFalse(DragClose.inZone(w / 2f, h / 2f, w, h, d)) }
    @Test fun bottomCornerDoesNot() { assertFalse(DragClose.inZone(40f, h - 40f, w, h, d)) }
}

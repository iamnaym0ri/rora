import android.graphics.Point;
import android.view.MotionEvent.PointerCoords;
import com.android.uiautomator.core.UiObject;
import com.android.uiautomator.core.UiSelector;
import com.android.uiautomator.testrunner.UiAutomatorTestCase;
import java.io.File;

/** Shell-only UIAutomator evidence helper; no application/data installation. */
public class B5Touch extends UiAutomatorTestCase {
  int value(String key) { return Integer.parseInt(getParams().getString(key)); }
  public void testPinch() throws Exception {
    assertEquals("com.rorasocial.app", getUiDevice().getCurrentPackageName());
    UiObject view = new UiObject(new UiSelector().className("android.webkit.WebView"));
    assertTrue(view.exists());
    final String shot = "/sdcard/b5-zoom-mid.png";
    Thread observer = new Thread(() -> { try { Thread.sleep(650); getUiDevice().takeScreenshot(new File(shot)); } catch (Exception ignored) {} });
    PointerCoords[] first = new PointerCoords[500], second = new PointerCoords[500];
    for (int i=0; i<500; i++) {
      float progress = Math.min(1f, i/90f);
      first[i] = point(value("x1") + (value("ex1")-value("x1"))*progress, value("y") + value("dy")*progress);
      second[i] = point(value("x2") + (value("ex2")-value("x2"))*progress, value("y") + value("dy")*progress);
    }
    observer.start(); assertTrue(view.performMultiPointerGesture(first, second)); observer.join();
    Thread.sleep(400); assertTrue(getUiDevice().takeScreenshot(new File("/sdcard/b5-zoom-after.png")));
  }
  public void testDrag() throws Exception {
    assertEquals("com.rorasocial.app", getUiDevice().getCurrentPackageName());
    Point start = new Point(value("x1"), value("y"));
    assertTrue(getUiDevice().swipe(new Point[]{start, start, new Point(value("ex1"), value("y"))}, 90));
    Thread.sleep(400); getUiDevice().takeScreenshot(new File("/sdcard/b5-drag-after.png"));
  }
  private PointerCoords point(float x, float y) { PointerCoords p=new PointerCoords();p.x=x;p.y=y;p.pressure=1;p.size=1;return p; }
}

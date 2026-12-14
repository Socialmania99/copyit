-keepclassmembers class app.copyit.android.Bridge { @android.webkit.JavascriptInterface <methods>; }
-keep class com.pedro.** { *; }

# Optional logging backend referenced by a dependency; not needed at runtime
-dontwarn org.slf4j.**
-dontwarn org.slf4j.impl.**
-dontwarn javax.annotation.**

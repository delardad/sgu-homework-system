# Add project specific ProGuard rules here.
# You can control the set of applied configuration files using the
# proguardFiles setting in build.gradle.
#
# For more details, see
#   http://developer.android.com/guide/developing/tools/proguard.html

# Правила R8 / ProGuard для релизной сборки Android (Capacitor 6 + WebView JS-мост)
-keep class com.getcapacitor.** { *; }
-keepclassmembers class * {
    @com.getcapacitor.PluginMethod <methods>;
    @android.webkit.JavascriptInterface <methods>;
}
-keepattributes *Annotation*,Signature,SourceFile,LineNumberTable
-dontwarn com.getcapacitor.**
-dontwarn org.apache.cordova.**

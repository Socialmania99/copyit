import java.util.Properties

plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

val keystoreProps = Properties().apply {
    val f = rootProject.file("keystore.properties")
    if (f.exists()) f.inputStream().use { load(it) }
}

android {
    testOptions { unitTests.isReturnDefaultValues = true }
    namespace = "app.copyit.android"
    compileSdk = 36

    defaultConfig {
        applicationId = "app.copyit.android"
        minSdk = 26
        targetSdk = 36
        versionCode = (System.getenv("VERSION_CODE") ?: "123").toInt()
        versionName = "1.2.3"
    }

    signingConfigs {
        create("release") {
            if (keystoreProps.isNotEmpty()) {
                storeFile = rootProject.file(keystoreProps.getProperty("storeFile"))
                storePassword = keystoreProps.getProperty("storePassword")
                keyAlias = keystoreProps.getProperty("keyAlias")
                keyPassword = keystoreProps.getProperty("keyPassword")
            }
        }
    }
    buildTypes {
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro")
            if (keystoreProps.isNotEmpty()) signingConfig = signingConfigs.getByName("release")
        }
    }
    compileOptions { sourceCompatibility = JavaVersion.VERSION_17; targetCompatibility = JavaVersion.VERSION_17 }
    kotlinOptions { jvmTarget = "17" }
    androidResources { noCompress += listOf("gz", "wasm", "traineddata") }
    packaging { jniLibs.useLegacyPackaging = false }   // 16 KB page-size ready: no native libraries of our own
    bundle { language { enableSplit = false } }
}

// Copies the Copyit UI (../windows/app) + android/web into app assets before every build.
val syncWeb by tasks.registering(Exec::class) {
    workingDir = rootProject.projectDir
    commandLine("node", "scripts/sync-web.js")
}
tasks.named("preBuild") { dependsOn(syncWeb) }

dependencies {
    implementation("androidx.core:core-ktx:1.15.0")
    implementation("androidx.appcompat:appcompat:1.7.0")
    implementation("androidx.webkit:webkit:1.12.1")
    implementation("androidx.browser:browser:1.8.0")   // one reused Custom Tab for web links
    testImplementation("junit:junit:4.13.2")
    implementation("androidx.activity:activity-ktx:1.9.3")
    implementation("com.github.pedroSG94.RootEncoder:library:2.5.5")   // RTMP screen streaming
}

import java.util.Properties

plugins {
    alias(libs.plugins.android.application)
    alias(libs.plugins.google.services)
}

// Release signing. The keystore and its passwords are NEVER kept in this
// project folder, because this folder is also what gets published to Netlify.
// Put them in a file in your Windows user folder instead:
//     C:\Users\<you>\.pomodoro-focus\keystore.properties
// with these four lines (see RELEASE-CHECKLIST.md):
//     storeFile=C:/Users/<you>/.pomodoro-focus/pomodoro-release.jks
//     storePassword=...
//     keyAlias=pomodoro
//     keyPassword=...
// If that file does not exist the project still builds; use Android Studio's
// Build > Generate Signed App Bundle wizard to sign instead.
val keystoreProperties = Properties().apply {
    val file = File(System.getProperty("user.home"), ".pomodoro-focus/keystore.properties")
    if (file.exists()) file.inputStream().use { load(it) }
}
val hasReleaseKeystore = keystoreProperties.getProperty("storeFile")?.isNotBlank() == true

android {
    namespace = "com.example.myapplication"
    compileSdk {
        version = release(37)
    }

    defaultConfig {
        applicationId = "com.pomodorofocus.timer"
        minSdk = 28
        targetSdk = 36
        versionCode = 33
        versionName = "1.32"

        testInstrumentationRunner = "androidx.test.runner.AndroidJUnitRunner"
    }

    signingConfigs {
        if (hasReleaseKeystore) {
            create("release") {
                storeFile = File(keystoreProperties.getProperty("storeFile"))
                storePassword = keystoreProperties.getProperty("storePassword")
                keyAlias = keystoreProperties.getProperty("keyAlias")
                keyPassword = keystoreProperties.getProperty("keyPassword")
            }
        }
    }

    buildTypes {
        release {
            if (hasReleaseKeystore) signingConfig = signingConfigs.getByName("release")
            optimization {
                enable = false
            }
        }
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_11
        targetCompatibility = JavaVersion.VERSION_11
    }
}

dependencies {
    implementation("com.google.firebase:firebase-messaging:25.1.3")
    implementation(libs.androidx.appcompat)
    implementation(libs.androidx.core.ktx)
    implementation(libs.androidx.credentials)
    implementation(libs.androidx.credentials.play.services.auth)
    implementation(libs.material)
    implementation(libs.googleid)
    implementation(libs.google.play.services.auth)
    implementation(libs.androidx.webkit)
    testImplementation(libs.junit)
    androidTestImplementation(libs.androidx.espresso.core)
    androidTestImplementation(libs.androidx.junit)
}

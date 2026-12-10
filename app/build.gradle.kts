plugins {
    id("com.android.application")
}

android {
    namespace = "com.jmg.hrportal"
    compileSdk = 36
    buildToolsVersion = "36.0.0"          // the version the workflow installs, so Gradle never downloads another one mid-build

    defaultConfig {
        applicationId = "com.jmg.hrportal"
        minSdk = 23
        targetSdk = 36
        versionCode = 1
        versionName = "1.0"
    }

    // Java 21: the build runs on JDK 21 and compiles at language level 21.
    // If your Android Studio only has JDK 17, change both lines to VERSION_17 (the code uses no Java 18-21 syntax).
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_21
        targetCompatibility = JavaVersion.VERSION_21
    }

    buildTypes {
        release {
            isMinifyEnabled = false
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro")
        }
    }
}

dependencies {
    // One Kotlin stdlib version for the whole app: security-crypto pulls kotlinx-coroutines, which drags
    // kotlin-stdlib-jdk7/jdk8 1.6.21 next to kotlin-stdlib 1.8.22 and the build fails on 20 duplicate classes.
    // At 1.8.22 the jdk7/jdk8 artifacts are empty, so the duplication is gone.
    implementation(platform("org.jetbrains.kotlin:kotlin-bom:1.8.22"))
    implementation("androidx.appcompat:appcompat:1.7.0")
    implementation("androidx.activity:activity:1.9.3")
    implementation("androidx.webkit:webkit:1.12.1")
    implementation("androidx.biometric:biometric:1.1.0")
    implementation("androidx.security:security-crypto:1.1.0-alpha06")
}

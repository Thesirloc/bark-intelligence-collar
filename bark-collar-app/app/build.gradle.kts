plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

android {
    namespace = "com.barkcollar.app"
    compileSdk = 36

    defaultConfig {
        applicationId = "com.barkcollar.app"
        minSdk = 29         // Android 10
        targetSdk = 36      // Android 16. Android 17 rules need an extra permission to reach the laptop.
        versionCode = 3
        versionName = "1.2"
        // Phones use arm64-v8a. For the emulator, build with -Pabis=x86_64
        ndk { abiFilters += (findProperty("abis") as String? ?: "arm64-v8a").split(",") }
    }

    signingConfigs {
        // The same key everywhere, so an APK built on any computer can update the one on the phone.
        // Prototype only. A real release needs a private key kept out of the repository.
        getByName("debug") { storeFile = file("prototype.keystore") }
    }

    buildTypes {
        release { signingConfig = signingConfigs.getByName("debug") }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    packaging.jniLibs {
        useLegacyPackaging = true       // compress the model library, which makes the APK much smaller
        excludes += setOf("**/libsherpa-onnx-c-api.so", "**/libsherpa-onnx-cxx-api.so")     // for C and C++ apps only
    }
}

kotlin { compilerOptions { jvmTarget = org.jetbrains.kotlin.gradle.dsl.JvmTarget.JVM_17 } }

dependencies {
    implementation("com.k2fsa:sherpa-onnx:2.0.4@aar")
}

plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

val longclawAppUrl = (project.findProperty("LONGCLAW_APP_URL") as String?)
    ?.trim()
    ?.takeIf { it.isNotEmpty() }
    ?: System.getenv("LONGCLAW_APP_URL")?.trim()?.takeIf { it.isNotEmpty() }
    ?: "https://longclaw.vercel.app"

val longclawPackageId = (project.findProperty("LONGCLAW_PACKAGE_ID") as String?)
    ?.trim()
    ?.takeIf { it.isNotEmpty() }
    ?: "app.longclaw.android"

android {
    namespace = "app.longclaw.android"
    compileSdk = 35

    defaultConfig {
        applicationId = longclawPackageId
        minSdk = 24
        targetSdk = 35
        versionCode = 130
        versionName = "1.3.0"

        buildConfigField("String", "LONGCLAW_BASE_URL", "\"$longclawAppUrl\"")
        manifestPlaceholders["longclawHost"] = runCatching {
            java.net.URI(longclawAppUrl).host ?: "longclaw.vercel.app"
        }.getOrDefault("longclaw.vercel.app")
    }

    signingConfigs {
        val keystorePath = System.getenv("ANDROID_KEYSTORE_PATH")?.trim()
        if (!keystorePath.isNullOrEmpty() && file(keystorePath).exists()) {
            create("release") {
                storeFile = file(keystorePath)
                storePassword = System.getenv("ANDROID_KEYSTORE_PASSWORD") ?: ""
                keyAlias = System.getenv("ANDROID_KEY_ALIAS") ?: "longclaw"
                keyPassword = System.getenv("ANDROID_KEY_PASSWORD") ?: ""
            }
        }
    }

    buildTypes {
        debug {
            isMinifyEnabled = false
            applicationIdSuffix = ".debug"
            versionNameSuffix = "-debug"
        }
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro"
            )
            signingConfigs.findByName("release")?.let { signingConfig = it }
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    kotlinOptions {
        jvmTarget = "17"
    }

    buildFeatures {
        buildConfig = true
    }
}

dependencies {
    implementation("androidx.core:core-ktx:1.15.0")
    implementation("androidx.appcompat:appcompat:1.7.0")
    implementation("androidx.activity:activity-ktx:1.9.3")
    implementation("androidx.core:core-splashscreen:1.0.1")
    implementation("androidx.browser:browser:1.8.0")
    implementation("androidx.webkit:webkit:1.12.1")
    implementation("com.google.android.material:material:1.12.0")
}

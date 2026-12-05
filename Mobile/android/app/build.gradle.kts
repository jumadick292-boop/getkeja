import java.io.FileInputStream
import java.util.Properties

plugins {
    id("com.android.application")
    id("com.google.gms.google-services")
    // The Flutter Gradle Plugin must be applied after the Android and Kotlin Gradle plugins.
    id("dev.flutter.flutter-gradle-plugin")
}

val keystorePropertiesFile = rootProject.file("key.properties")
val keystoreProperties = Properties()
if (keystorePropertiesFile.isFile) {
    keystoreProperties.load(FileInputStream(keystorePropertiesFile))
}
val releaseStorePath = keystoreProperties.getProperty("storeFile")?.trim().orEmpty()
val releaseStoreFile = if (releaseStorePath.isEmpty()) null else rootProject.file(releaseStorePath)
val releaseSigningRequiredProperties = listOf(
    "storeFile" to releaseStorePath,
    "storePassword" to keystoreProperties.getProperty("storePassword")?.trim().orEmpty(),
    "keyAlias" to keystoreProperties.getProperty("keyAlias")?.trim().orEmpty(),
    "keyPassword" to keystoreProperties.getProperty("keyPassword")?.trim().orEmpty(),
)

val validateReleaseSigning = tasks.register("validateReleaseSigning") {
    group = "verification"
    description = "Checks that release signing uses a configured, existing keystore."
    doLast {
        val missing = releaseSigningRequiredProperties
            .filter { (_, value) -> value.isEmpty() }
            .map { (name, _) -> name }
        if (missing.isNotEmpty()) {
            throw GradleException(
                "Release signing is not configured. Missing required key.properties values: ${missing.joinToString()}. " +
                    "See Mobile/android/key.properties.example."
            )
        }
        if (releaseStoreFile == null || !releaseStoreFile.isFile) {
            throw GradleException(
                "Release signing keystore file does not exist or is not a file. Check the storeFile path in key.properties."
            )
        }
    }
}

tasks.configureEach {
    val releaseBuildTask = name.contains("Release") &&
        (name.startsWith("assemble") || name.startsWith("bundle") ||
            name.startsWith("package") || name.startsWith("sign") ||
            name.startsWith("validateSigning"))
    if (releaseBuildTask) dependsOn(validateReleaseSigning)
}
val mapsPropertiesFile = rootProject.file("local.properties")
val mapsProperties = Properties()
if (mapsPropertiesFile.exists()) {
    mapsProperties.load(FileInputStream(mapsPropertiesFile))
}

android {
    namespace = "com.getkeja.mobile.a7c29f"
    compileSdk = flutter.compileSdkVersion
    ndkVersion = flutter.ndkVersion

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    defaultConfig {
        // TODO: Specify your own unique Application ID (https://developer.android.com/studio/build/application-id.html).
        applicationId = "com.getkeja.mobile.a7c29f"
        // You can update the following values to match your application needs.
        // For more information, see: https://flutter.dev/to/review-gradle-config.
        minSdk = flutter.minSdkVersion
        targetSdk = flutter.targetSdkVersion
        manifestPlaceholders["GOOGLE_MAPS_API_KEY"] =
            mapsProperties.getProperty("GOOGLE_MAPS_API_KEY", "")
        // Uses the version code from pubspec.yaml. When using split APKs, 1000 * ABI_VERSION
        // is added automatically by Flutter. (https://developer.android.com/studio/build/configure-apk-splits#configure-APK-versions)
        // You can force using the value of versionCode by specifying the `-P force-version-code-ignoring-abi=true`
        // flag during build.
        versionCode = flutter.versionCode
        versionName = flutter.versionName
    }

    signingConfigs {
        create("release") {
            if (releaseStoreFile != null) storeFile = releaseStoreFile
            keystoreProperties.getProperty("storePassword")?.takeIf { it.isNotBlank() }?.let { storePassword = it }
            keystoreProperties.getProperty("keyAlias")?.takeIf { it.isNotBlank() }?.let { keyAlias = it }
            keystoreProperties.getProperty("keyPassword")?.takeIf { it.isNotBlank() }?.let { keyPassword = it }
        }
    }

    buildTypes {
        release {
            signingConfig = signingConfigs.getByName("release")
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
            )
        }
    }
}

kotlin {
    compilerOptions {
        jvmTarget = org.jetbrains.kotlin.gradle.dsl.JvmTarget.JVM_17
    }
}

flutter {
    source = "../.."
}

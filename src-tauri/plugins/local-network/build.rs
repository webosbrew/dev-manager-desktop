fn main() {
    tauri_plugin::Builder::new(&["document_name"])
        .android_path("android")
        .build();
}

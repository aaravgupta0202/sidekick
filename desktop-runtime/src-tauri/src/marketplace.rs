use warp::Filter;
use std::convert::Infallible;
use reqwest;
use zip::ZipArchive;
use std::fs;
use std::io;
use std::path::PathBuf;
use std::sync::Arc;
use crate::state_engine::StateEngine;

pub async fn run_server(state: Arc<StateEngine>, port: u16) {
    let cors = warp::cors()
        .allow_any_origin()
        .allow_headers(vec!["User-Agent", "Sec-Fetch-Mode", "Referer", "Origin", "Access-Control-Request-Method", "Access-Control-Request-Headers", "content-type"])
        .allow_methods(vec!["GET", "POST", "OPTIONS"]);

    let install_route = warp::path("install")
        .and(warp::query::<std::collections::HashMap<String, String>>())
        .and(warp::any().map(move || state.clone()))
        .and_then(handle_install)
        .with(cors)
        .boxed();

    println!("Marketplace local server listening on http://127.0.0.1:{}", port);
    warp::serve(install_route).run(([127, 0, 0, 1], port)).await;
}

async fn handle_install(
    params: std::collections::HashMap<String, String>,
    state: Arc<StateEngine>,
) -> Result<impl warp::Reply, Infallible> {
    if let (Some(id), Some(url)) = (params.get("id"), params.get("url")) {
        match download_and_install_companion(id, url, &state).await {
            Ok(_) => Ok(warp::reply::json(&serde_json::json!({ "success": true }))),
            Err(e) => {
                eprintln!("Failed to install {}: {}", id, e);
                Ok(warp::reply::json(&serde_json::json!({ "success": false, "error": e.to_string() })))
            }
        }
    } else {
        Ok(warp::reply::json(&serde_json::json!({ "success": false, "error": "Missing id or url parameter" })))
    }
}

async fn download_and_install_companion(id: &str, url: &str, state: &StateEngine) -> Result<(), Box<dyn std::error::Error>> {
    println!("Downloading companion: {} from {}", id, url);
    
    let resp = reqwest::get(url).await?;
    if !resp.status().is_success() {
        return Err(format!("Download failed with status: {}", resp.status()).into());
    }

    let bytes = resp.bytes().await?;
    
    // Save to temp file
    let temp_dir = std::env::temp_dir();
    let zip_path = temp_dir.join(format!("{}.zip", id));
    fs::write(&zip_path, &bytes)?;

    // Extract
    let extract_target = PathBuf::from(crate::COMPANIONS_DIR).join(id);
    if extract_target.exists() {
        fs::remove_dir_all(&extract_target)?;
    }
    
    let file = fs::File::open(&zip_path)?;
    let mut archive = ZipArchive::new(file)?;
    
    for i in 0..archive.len() {
        let mut file = archive.by_index(i)?;
        let outpath = match file.enclosed_name() {
            Some(path) => extract_target.join(path),
            None => continue,
        };

        if (*file.name()).ends_with('/') {
            fs::create_dir_all(&outpath)?;
        } else {
            if let Some(p) = outpath.parent() {
                if !p.exists() {
                    fs::create_dir_all(p)?;
                }
            }
            let mut outfile = fs::File::create(&outpath)?;
            io::copy(&mut file, &mut outfile)?;
        }
    }
    
    // Trigger a reload in the state engine
    state.scan_companions().await;
    println!("Successfully installed {}", id);

    Ok(())
}

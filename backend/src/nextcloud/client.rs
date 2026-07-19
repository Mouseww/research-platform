use reqwest::{header, Client as HttpClient};
use std::time::Duration;

use crate::error::{AppError, Result};

#[derive(Clone)]
pub struct NextcloudClient {
    base_url: String,
    http_client: HttpClient,
    username: String,
    password: String,
}

impl NextcloudClient {
    pub fn new(base_url: &str, username: &str, password: &str) -> Result<Self> {
        let http_client = HttpClient::builder()
            .timeout(Duration::from_secs(30))
            .build()
            .map_err(|e| AppError::InternalError(format!("Failed to create HTTP client: {}", e)))?;

        Ok(Self {
            base_url: base_url.trim_end_matches('/').to_string(),
            http_client,
            username: username.to_string(),
            password: password.to_string(),
        })
    }

    pub fn from_env() -> Result<Self> {
        let base_url = std::env::var("NEXTCLOUD_URL")
            .map_err(|_| AppError::InternalError("NEXTCLOUD_URL not set".to_string()))?;
        let username = std::env::var("NEXTCLOUD_ADMIN_USER")
            .map_err(|_| AppError::InternalError("NEXTCLOUD_ADMIN_USER not set".to_string()))?;
        let password = std::env::var("NEXTCLOUD_ADMIN_PASS")
            .map_err(|_| AppError::InternalError("NEXTCLOUD_ADMIN_PASS not set".to_string()))?;
        
        Self::new(&base_url, &username, &password)
    }

    pub async fn create_user(&self, username: &str, password: &str) -> Result<()> {
        let url = format!("{}/ocs/v1.php/cloud/users", self.base_url);

        let mut form = std::collections::HashMap::new();
        form.insert("userid", username);
        form.insert("password", password);

        let response = self
            .http_client
            .post(&url)
            .basic_auth(&self.username, Some(&self.password))
            .header(header::CONTENT_TYPE, "application/x-www-form-urlencoded")
            .form(&form)
            .send()
            .await
            .map_err(|e| AppError::NextcloudError(format!("Failed to create user: {}", e)))?;

        if !response.status().is_success() {
            return Err(AppError::NextcloudError(format!(
                "Create user failed with status: {}",
                response.status()
            )));
        }

        Ok(())
    }

    pub async fn create_folder(&self, username: &str, path: &str) -> Result<()> {
        let url = format!(
            "{}/remote.php/dav/files/{}/{}",
            self.base_url, username, path
        );

        let response = self
            .http_client
            .request(reqwest::Method::from_bytes(b"MKCOL").unwrap(), &url)
            .basic_auth(username, Some(&self.password))
            .send()
            .await
            .map_err(|e| AppError::NextcloudError(format!("Failed to create folder: {}", e)))?;

        if !response.status().is_success() && response.status().as_u16() != 405 {
            // 405 means folder already exists
            return Err(AppError::NextcloudError(format!(
                "Create folder failed with status: {}",
                response.status()
            )));
        }

        Ok(())
    }

    pub async fn upload_file(
        &self,
        username: &str,
        path: &str,
        content: &[u8],
    ) -> Result<()> {
        let url = format!(
            "{}/remote.php/dav/files/{}/{}",
            self.base_url, username, path
        );

        let response = self
            .http_client
            .put(&url)
            .basic_auth(username, Some(&self.password))
            .body(content.to_vec())
            .send()
            .await
            .map_err(|e| AppError::NextcloudError(format!("Failed to upload file: {}", e)))?;

        if !response.status().is_success() {
            return Err(AppError::NextcloudError(format!(
                "Upload file failed with status: {}",
                response.status()
            )));
        }

        Ok(())
    }

    pub async fn download_file(&self, username: &str, path: &str) -> Result<Vec<u8>> {
        let url = format!(
            "{}/remote.php/dav/files/{}/{}",
            self.base_url, username, path
        );

        let response = self
            .http_client
            .get(&url)
            .basic_auth(username, Some(&self.password))
            .send()
            .await
            .map_err(|e| AppError::NextcloudError(format!("Failed to download file: {}", e)))?;

        if !response.status().is_success() {
            return Err(AppError::NextcloudError(format!(
                "Download file failed with status: {}",
                response.status()
            )));
        }

        let bytes = response
            .bytes()
            .await
            .map_err(|e| AppError::NextcloudError(format!("Failed to read file content: {}", e)))?;

        Ok(bytes.to_vec())
    }

    pub async fn list_files(&self, username: &str, path: &str) -> Result<Vec<String>> {
        let url = format!(
            "{}/remote.php/dav/files/{}/{}",
            self.base_url, username, path
        );

        // WebDAV PROPFIND 请求体
        let propfind_body = r#"<?xml version="1.0"?>
<d:propfind xmlns:d="DAV:">
  <d:prop>
    <d:displayname/>
    <d:resourcetype/>
    <d:getcontentlength/>
    <d:getlastmodified/>
  </d:prop>
</d:propfind>"#;

        let response = self
            .http_client
            .request(reqwest::Method::from_bytes(b"PROPFIND").unwrap(), &url)
            .basic_auth(&self.username, Some(&self.password))
            .header("Depth", "1")
            .header("Content-Type", "application/xml")
            .body(propfind_body)
            .send()
            .await
            .map_err(|e| AppError::NextcloudError(format!("Failed to list files: {}", e)))?;

        if !response.status().is_success() {
            return Err(AppError::NextcloudError(format!(
                "Failed to list files: {}",
                response.status()
            )));
        }

        let body = response
            .text()
            .await
            .map_err(|e| AppError::NextcloudError(format!("Failed to read response: {}", e)))?;

        // 解析 WebDAV XML 响应
        // 简化版：提取 displayname 标签内容
        let mut files = Vec::new();
        for line in body.lines() {
            if line.contains("<d:displayname>") {
                if let Some(start) = line.find("<d:displayname>") {
                    if let Some(end) = line.find("</d:displayname>") {
                        let filename = line[start + 15..end].to_string();
                        if !filename.is_empty() && filename != path {
                            files.push(filename);
                        }
                    }
                }
            }
        }

        Ok(files)
    }

    pub async fn delete_file(&self, username: &str, path: &str) -> Result<()> {
        let url = format!(
            "{}/remote.php/dav/files/{}/{}",
            self.base_url, username, path
        );

        let response = self
            .http_client
            .delete(&url)
            .basic_auth(username, Some(&self.password))
            .send()
            .await
            .map_err(|e| AppError::NextcloudError(format!("Failed to delete file: {}", e)))?;

        if !response.status().is_success() && response.status().as_u16() != 404 {
            return Err(AppError::NextcloudError(format!(
                "Delete file failed with status: {}",
                response.status()
            )));
        }

        Ok(())
    }
}

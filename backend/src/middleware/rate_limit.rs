use axum::{
    body::Body,
    extract::Request,
    http::{HeaderValue, Response, StatusCode},
    middleware::Next,
};
use std::{
    collections::HashMap,
    net::IpAddr,
    sync::Arc,
    time::{Duration, Instant},
};
use tokio::sync::Mutex;

#[derive(Clone)]
pub struct RateLimitEntry {
    count: u32,
    window_start: Instant,
}

#[derive(Clone)]
pub struct RateLimiter {
    // IP -> RateLimitEntry
    store: Arc<Mutex<HashMap<IpAddr, RateLimitEntry>>>,
    max_requests: u32,
    window_duration: Duration,
}

impl RateLimiter {
    pub fn new(max_requests: u32, window_seconds: u64) -> Self {
        Self {
            store: Arc::new(Mutex::new(HashMap::new())),
            max_requests,
            window_duration: Duration::from_secs(window_seconds),
        }
    }

    pub async fn check_rate_limit(&self, ip: IpAddr) -> Result<(), (u32, Duration)> {
        let mut store = self.store.lock().await;
        let now = Instant::now();

        let entry = store.entry(ip).or_insert(RateLimitEntry {
            count: 0,
            window_start: now,
        });

        // Check if the window has expired
        if now.duration_since(entry.window_start) >= self.window_duration {
            // Reset the window
            entry.count = 0;
            entry.window_start = now;
        }

        // Increment the count
        entry.count += 1;

        // Check if limit exceeded
        if entry.count > self.max_requests {
            let retry_after = self.window_duration - now.duration_since(entry.window_start);
            return Err((entry.count, retry_after));
        }

        Ok(())
    }

    pub async fn get_remaining(&self, ip: IpAddr) -> u32 {
        let store = self.store.lock().await;
        if let Some(entry) = store.get(&ip) {
            let now = Instant::now();
            if now.duration_since(entry.window_start) >= self.window_duration {
                return self.max_requests;
            }
            return self.max_requests.saturating_sub(entry.count);
        }
        self.max_requests
    }

    pub async fn cleanup_old_entries(&self) {
        let mut store = self.store.lock().await;
        let now = Instant::now();
        let cutoff_duration = self.window_duration * 2;

        store.retain(|_, entry| now.duration_since(entry.window_start) < cutoff_duration);
    }
}

pub async fn rate_limit_middleware(
    request: Request,
    next: Next,
) -> Result<Response<Body>, StatusCode> {
    // Skip rate limiting for health check
    if request.uri().path() == "/health" {
        return Ok(next.run(request).await);
    }

    // Get client IP from the connection
    let client_ip = request
        .extensions()
        .get::<std::net::SocketAddr>()
        .and_then(|addr| Some(addr.ip()));

    if client_ip.is_none() {
        tracing::warn!("Unable to determine client IP for rate limiting");
        return Ok(next.run(request).await);
    }

    let client_ip = client_ip.unwrap();

    // Create or get rate limiter (100 requests per 60 seconds)
    // In production, this should be passed via extension or app state
    let rate_limiter = RateLimiter::new(100, 60);

    match rate_limiter.check_rate_limit(client_ip).await {
        Ok(()) => {
            let remaining = rate_limiter.get_remaining(client_ip).await;
            let mut response = next.run(request).await;

            // Add rate limit headers
            let headers = response.headers_mut();
            headers.insert("X-RateLimit-Limit", HeaderValue::from_static("100"));
            headers.insert(
                "X-RateLimit-Remaining",
                HeaderValue::from_str(&remaining.to_string()).unwrap_or(HeaderValue::from_static("0")),
            );

            Ok(response)
        }
        Err((count, retry_after)) => {
            tracing::warn!(
                "Rate limit exceeded for IP {}: {} requests",
                client_ip,
                count
            );

            let mut response = Response::new(Body::from(
                serde_json::json!({
                    "error": "Rate limit exceeded",
                    "message": format!("Maximum 100 requests per 60 seconds allowed"),
                    "retry_after_seconds": retry_after.as_secs()
                })
                .to_string(),
            ));

            *response.status_mut() = StatusCode::TOO_MANY_REQUESTS;
            response.headers_mut().insert(
                "Content-Type",
                HeaderValue::from_static("application/json"),
            );
            response.headers_mut().insert(
                "Retry-After",
                HeaderValue::from_str(&retry_after.as_secs().to_string())
                    .unwrap_or(HeaderValue::from_static("60")),
            );

            Ok(response)
        }
    }
}

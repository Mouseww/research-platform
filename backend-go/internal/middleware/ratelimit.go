package middleware

import (
	"net/http"
	"sync"
	"time"

	"github.com/gin-gonic/gin"
)

// RateLimiter 使用令牌桶算法实现速率限制
type RateLimiter struct {
	mu         sync.RWMutex
	buckets    map[string]*TokenBucket
	rate       int           // 每秒允许的请求数
	burst      int           // 允许的突发请求数
	expiration time.Duration // bucket 过期时间
}

// TokenBucket 令牌桶
type TokenBucket struct {
	tokens     int
	lastRefill time.Time
}

// NewRateLimiter 创建新的速率限制器
// rate: 每秒允许的请求数
// burst: 允许的突发请求数（通常设置为 rate 的 2-5 倍）
func NewRateLimiter(rate, burst int) *RateLimiter {
	return &RateLimiter{
		buckets:    make(map[string]*TokenBucket),
		rate:       rate,
		burst:      burst,
		expiration: 5 * time.Minute, // 5 分钟无请求后清理 bucket
	}
}

// Allow 检查是否允许请求
func (rl *RateLimiter) Allow(key string) bool {
	rl.mu.Lock()
	defer rl.mu.Unlock()

	now := time.Now()

	// 获取或创建 bucket
	bucket, exists := rl.buckets[key]
	if !exists {
		bucket = &TokenBucket{
			tokens:     rl.burst,
			lastRefill: now,
		}
		rl.buckets[key] = bucket
	}

	// 计算应该补充的 token 数量
	elapsed := now.Sub(bucket.lastRefill)
	tokensToAdd := int(elapsed.Seconds() * float64(rl.rate))

	if tokensToAdd > 0 {
		bucket.tokens += tokensToAdd
		if bucket.tokens > rl.burst {
			bucket.tokens = rl.burst
		}
		bucket.lastRefill = now
	}

	// 检查是否有可用 token
	if bucket.tokens > 0 {
		bucket.tokens--
		return true
	}

	return false
}

// CleanupExpired 清理过期的 bucket (定期调用)
func (rl *RateLimiter) CleanupExpired() {
	rl.mu.Lock()
	defer rl.mu.Unlock()

	now := time.Now()
	for key, bucket := range rl.buckets {
		if now.Sub(bucket.lastRefill) > rl.expiration {
			delete(rl.buckets, key)
		}
	}
}

// RateLimit 速率限制中间件
// 根据 IP 地址进行限流
func RateLimit(rate, burst int) gin.HandlerFunc {
	limiter := NewRateLimiter(rate, burst)

	// 启动定期清理任务
	go func() {
		ticker := time.NewTicker(1 * time.Minute)
		defer ticker.Stop()
		for range ticker.C {
			limiter.CleanupExpired()
		}
	}()

	return func(c *gin.Context) {
		// 使用 IP 地址作为限流键
		clientIP := c.ClientIP()

		if !limiter.Allow(clientIP) {
			c.JSON(http.StatusTooManyRequests, gin.H{
				"error":   "Rate limit exceeded",
				"message": "Too many requests. Please try again later.",
			})
			c.Abort()
			return
		}

		c.Next()
	}
}

// RateLimitByUser 基于用户 ID 的速率限制中间件
// 需要在 JWTAuth 之后使用
func RateLimitByUser(rate, burst int) gin.HandlerFunc {
	limiter := NewRateLimiter(rate, burst)

	go func() {
		ticker := time.NewTicker(1 * time.Minute)
		defer ticker.Stop()
		for range ticker.C {
			limiter.CleanupExpired()
		}
	}()

	return func(c *gin.Context) {
		// 从上下文获取用户 ID
		userID, exists := c.Get("user_id")
		if !exists {
			// 如果没有用户 ID，fallback 到 IP 限流
			userID = c.ClientIP()
		}

		key := userID.(string)

		if !limiter.Allow(key) {
			c.JSON(http.StatusTooManyRequests, gin.H{
				"error":   "Rate limit exceeded",
				"message": "Too many requests. Please try again later.",
			})
			c.Abort()
			return
		}

		c.Next()
	}
}

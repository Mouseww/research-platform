package config

import (
	"fmt"
	"os"
)

type Config struct {
	// 数据库
	DatabaseURL string
	
	// Redis
	RedisURL string
	
	// JWT
	JWTSecret string
	
	// 加密密钥（用于加密敏感数据如 API Keys）
	EncryptionKey string
	
	// 服务器
	ServerPort string
	
	// 存储 (SeaweedFS)
	SeaweedFSMaster string
	SeaweedFSFiler  string
	SeaweedFSS3Endpoint string
	SeaweedFSAccessKey  string
	SeaweedFSSecretKey  string
	
	// API
	APIBaseURL string
}

func Load() (*Config, error) {
	cfg := &Config{
		DatabaseURL:         getEnv("DATABASE_URL", ""),
		RedisURL:            getEnv("REDIS_URL", "redis://localhost:6379"),
		JWTSecret:           getEnv("JWT_SECRET", ""),
		EncryptionKey:       getEnv("ENCRYPTION_KEY", ""),
		ServerPort:          getEnv("SERVER_PORT", "8000"),
		SeaweedFSMaster:     getEnv("SEAWEEDFS_MASTER_URL", "http://seaweedfs-master:9333"),
		SeaweedFSFiler:      getEnv("SEAWEEDFS_FILER_URL", "http://seaweedfs-filer:8888"),
		SeaweedFSS3Endpoint: getEnv("SEAWEEDFS_S3_ENDPOINT", "http://seaweedfs-s3:8333"),
		SeaweedFSAccessKey:  getEnv("SEAWEEDFS_ACCESS_KEY", "admin"),
		SeaweedFSSecretKey:  getEnv("SEAWEEDFS_SECRET_KEY", "admin"),
		APIBaseURL:          getEnv("API_BASE_URL", "http://localhost:8000"),
	}
	
	if cfg.DatabaseURL == "" {
		return nil, fmt.Errorf("DATABASE_URL is required")
	}
	if cfg.JWTSecret == "" {
		return nil, fmt.Errorf("JWT_SECRET is required")
	}
	// 加密密钥验证由 crypto 包处理
	
	return cfg, nil
}

func getEnv(key, defaultValue string) string {
	if value := os.Getenv(key); value != "" {
		return value
	}
	return defaultValue
}

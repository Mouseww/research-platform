package crypto

import (
	"crypto/rand"
	"encoding/hex"
	"fmt"
	"os"
	"sync"
)

var (
	globalEncryptor     *Encryptor
	globalEncryptorOnce sync.Once
	encryptorErr        error
)

// initGlobalEncryptor 初始化全局加密器
func initGlobalEncryptor() {
	keyHex := os.Getenv("ENCRYPTION_KEY")
	if keyHex == "" {
		// 如果没有设置加密密钥，使用警告但不阻止启动
		fmt.Fprintf(os.Stderr, "WARNING: ENCRYPTION_KEY not set. API keys will be stored in plaintext.\n")
		encryptorErr = fmt.Errorf("encryption not configured")
		return
	}

	// 将十六进制字符串解码为字节
	key, err := hex.DecodeString(keyHex)
	if err != nil {
		encryptorErr = fmt.Errorf("ENCRYPTION_KEY must be a valid hex string: %w", err)
		return
	}

	enc, err := NewEncryptor(key)
	if err != nil {
		encryptorErr = err
		return
	}

	globalEncryptor = enc
	encryptorErr = nil
}

// InitEncryption 初始化加密系统（提前调用以检查配置）
func InitEncryption() error {
	globalEncryptorOnce.Do(initGlobalEncryptor)
	return encryptorErr
}

// Encrypt 使用全局加密器加密数据
func Encrypt(plaintext string) (string, error) {
	globalEncryptorOnce.Do(initGlobalEncryptor)
	if encryptorErr != nil {
		// 如果加密未配置，返回明文（不安全，但不阻止运行）
		return plaintext, nil
	}
	return globalEncryptor.Encrypt(plaintext)
}

// Decrypt 使用全局加密器解密数据
func Decrypt(ciphertext string) (string, error) {
	globalEncryptorOnce.Do(initGlobalEncryptor)
	if encryptorErr != nil {
		// 如果加密未配置，返回原始值
		return ciphertext, nil
	}
	return globalEncryptor.Decrypt(ciphertext)
}

// GenerateEncryptionKey 生成一个随机的 AES-256 密钥（32字节）
func GenerateEncryptionKey() (string, error) {
	key := make([]byte, 32)
	if _, err := rand.Read(key); err != nil {
		return "", err
	}
	return hex.EncodeToString(key), nil
}

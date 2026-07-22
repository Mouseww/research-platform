package api

import (
	"bytes"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"research-platform/backend/internal/crypto"
	"research-platform/backend/internal/models"
	"strings"
	"time"
)

// testProviderConnection 测试 Provider 连接
func testProviderConnection(provider models.Provider) error {
	baseURL := provider.BaseURL
	if baseURL == "" {
		baseURL = getDefaultBaseURL(provider.Type)
	}

	// 解密 API Key
	apiKey, err := crypto.Decrypt(provider.APIKey)
	if err != nil {
		return fmt.Errorf("failed to decrypt API key: %w", err)
	}

	// 构建 models API 端点，处理可能已包含 /v1 的情况
	baseURL = strings.TrimSuffix(baseURL, "/")
	if strings.HasSuffix(baseURL, "/v1") {
		baseURL = strings.TrimSuffix(baseURL, "/v1")
	}
	modelsURL := baseURL + "/v1/models"

	// 创建请求
	req, err := http.NewRequest("GET", modelsURL, nil)
	if err != nil {
		return fmt.Errorf("failed to create request: %w", err)
	}

	// 设置认证头
	req.Header.Set("Authorization", "Bearer "+apiKey)
	req.Header.Set("Content-Type", "application/json")

	// 发送请求
	client := &http.Client{Timeout: 10 * time.Second}
	resp, err := client.Do(req)
	if err != nil {
		return fmt.Errorf("connection failed: %w", err)
	}
	defer resp.Body.Close()

	// 检查响应状态
	if resp.StatusCode != http.StatusOK {
		body, _ := io.ReadAll(resp.Body)
		return fmt.Errorf("API returned status %d: %s", resp.StatusCode, string(body))
	}

	return nil
}

// fetchModelsFromProvider 从 Provider 拉取模型列表
func fetchModelsFromProvider(provider models.Provider) ([]string, error) {
	baseURL := provider.BaseURL
	if baseURL == "" {
		baseURL = getDefaultBaseURL(provider.Type)
	}

	// 解密 API Key
	apiKey, err := crypto.Decrypt(provider.APIKey)
	if err != nil {
		return nil, fmt.Errorf("failed to decrypt API key: %w", err)
	}

	// 构建 models API 端点，智能处理 /v1 后缀
	baseURL = strings.TrimSuffix(baseURL, "/")
	if strings.HasSuffix(baseURL, "/v1") {
		baseURL = strings.TrimSuffix(baseURL, "/v1")
	}
	modelsURL := baseURL + "/v1/models"

	// 创建请求
	req, err := http.NewRequest("GET", modelsURL, nil)
	if err != nil {
		return nil, fmt.Errorf("failed to create request: %w", err)
	}

	// 设置认证头
	req.Header.Set("Authorization", "Bearer "+apiKey)
	req.Header.Set("Content-Type", "application/json")

	// 发送请求
	client := &http.Client{Timeout: 30 * time.Second}
	resp, err := client.Do(req)
	if err != nil {
		return nil, fmt.Errorf("request failed: %w", err)
	}
	defer resp.Body.Close()

	// 检查响应状态
	if resp.StatusCode != http.StatusOK {
		body, _ := io.ReadAll(resp.Body)
		return nil, fmt.Errorf("API returned status %d: %s", resp.StatusCode, string(body))
	}

	// 解析响应
	body, err := io.ReadAll(resp.Body)
	if err != nil {
		return nil, fmt.Errorf("failed to read response: %w", err)
	}

	var response struct {
		Data []struct {
			ID      string `json:"id"`
			Object  string `json:"object"`
			Created int64  `json:"created"`
			OwnedBy string `json:"owned_by"`
		} `json:"data"`
	}

	if err := json.Unmarshal(body, &response); err != nil {
		return nil, fmt.Errorf("failed to parse response: %w", err)
	}

	// 提取模型 ID
	modelIDs := make([]string, 0, len(response.Data))
	for _, model := range response.Data {
		modelIDs = append(modelIDs, model.ID)
	}

	return modelIDs, nil
}

// getDefaultBaseURL 获取 Provider 类型的默认 Base URL
func getDefaultBaseURL(providerType models.ProviderType) string {
	switch providerType {
	case models.ProviderTypeOpenAI:
		return "https://api.openai.com"
	case models.ProviderTypeAnthropic:
		return "https://api.anthropic.com"
	case models.ProviderTypeOllama:
		return "http://localhost:11434"
	default:
		return ""
	}
}

// testChatCompletion 测试聊天补全功能（可选）
func testChatCompletion(provider models.Provider) error {
	baseURL := provider.BaseURL
	if baseURL == "" {
		baseURL = getDefaultBaseURL(provider.Type)
	}

	// 解密 API Key
	apiKey, err := crypto.Decrypt(provider.APIKey)
	if err != nil {
		return fmt.Errorf("failed to decrypt API key: %w", err)
	}

	chatURL := strings.TrimSuffix(baseURL, "/") + "/v1/chat/completions"

	// 构建测试请求
	requestBody := map[string]interface{}{
		"model": "gpt-3.5-turbo", // 使用常见模型
		"messages": []map[string]string{
			{"role": "user", "content": "test"},
		},
		"max_tokens": 5,
	}

	jsonData, err := json.Marshal(requestBody)
	if err != nil {
		return fmt.Errorf("failed to marshal request: %w", err)
	}

	req, err := http.NewRequest("POST", chatURL, bytes.NewBuffer(jsonData))
	if err != nil {
		return fmt.Errorf("failed to create request: %w", err)
	}

	req.Header.Set("Authorization", "Bearer "+apiKey)
	req.Header.Set("Content-Type", "application/json")

	client := &http.Client{Timeout: 30 * time.Second}
	resp, err := client.Do(req)
	if err != nil {
		return fmt.Errorf("request failed: %w", err)
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusOK {
		body, _ := io.ReadAll(resp.Body)
		return fmt.Errorf("API returned status %d: %s", resp.StatusCode, string(body))
	}

	return nil
}

package storage

import (
	"bytes"
	"fmt"
	"io"
	"net/http"
	"path/filepath"
	"time"
)

type SeaweedFSClient struct {
	masterURL   string
	filerURL    string
	s3Endpoint  string
	accessKey   string
	secretKey   string
	httpClient  *http.Client
}

func NewSeaweedFSClient(masterURL, filerURL, s3Endpoint, accessKey, secretKey string) *SeaweedFSClient {
	return &SeaweedFSClient{
		masterURL:  masterURL,
		filerURL:   filerURL,
		s3Endpoint: s3Endpoint,
		accessKey:  accessKey,
		secretKey:  secretKey,
		httpClient: &http.Client{Timeout: 30 * time.Second},
	}
}

// UploadFile 上传文件到 SeaweedFS
func (c *SeaweedFSClient) UploadFile(path string, filename string, content []byte) error {
	// 1. 从 Master 获取文件ID
	assignResp, err := c.httpClient.Get(c.masterURL + "/dir/assign")
	if err != nil {
		return fmt.Errorf("failed to assign file: %w", err)
	}
	defer assignResp.Body.Close()

	if assignResp.StatusCode != http.StatusOK {
		return fmt.Errorf("assign failed with status: %d", assignResp.StatusCode)
	}

	// 2. 上传到 Volume Server (简化版，实际需要解析 assign 响应)
	fullPath := filepath.Join(path, filename)
	uploadURL := fmt.Sprintf("%s%s", c.filerURL, fullPath)

	req, err := http.NewRequest("POST", uploadURL, bytes.NewReader(content))
	if err != nil {
		return fmt.Errorf("failed to create request: %w", err)
	}

	resp, err := c.httpClient.Do(req)
	if err != nil {
		return fmt.Errorf("failed to upload: %w", err)
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusOK && resp.StatusCode != http.StatusCreated {
		return fmt.Errorf("upload failed with status: %d", resp.StatusCode)
	}

	return nil
}

// DownloadFile 从 SeaweedFS 下载文件
func (c *SeaweedFSClient) DownloadFile(path string) ([]byte, error) {
	url := fmt.Sprintf("%s%s", c.filerURL, path)
	resp, err := c.httpClient.Get(url)
	if err != nil {
		return nil, fmt.Errorf("failed to download: %w", err)
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusOK {
		return nil, fmt.Errorf("download failed with status: %d", resp.StatusCode)
	}

	return io.ReadAll(resp.Body)
}

// DeleteFile 删除文件
func (c *SeaweedFSClient) DeleteFile(path string) error {
	url := fmt.Sprintf("%s%s", c.filerURL, path)
	req, err := http.NewRequest("DELETE", url, nil)
	if err != nil {
		return fmt.Errorf("failed to create request: %w", err)
	}

	resp, err := c.httpClient.Do(req)
	if err != nil {
		return fmt.Errorf("failed to delete: %w", err)
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusOK && resp.StatusCode != http.StatusNoContent {
		return fmt.Errorf("delete failed with status: %d", resp.StatusCode)
	}

	return nil
}

// ListFiles 列出目录下的文件
func (c *SeaweedFSClient) ListFiles(path string) ([]string, error) {
	url := fmt.Sprintf("%s%s?limit=1000", c.filerURL, path)
	resp, err := c.httpClient.Get(url)
	if err != nil {
		return nil, fmt.Errorf("failed to list: %w", err)
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusOK {
		return nil, fmt.Errorf("list failed with status: %d", resp.StatusCode)
	}

	// 简化版：实际需要解析 JSON 响应
	return []string{}, nil
}

// CreateFolder 创建目录
func (c *SeaweedFSClient) CreateFolder(path string) error {
	url := fmt.Sprintf("%s%s", c.filerURL, path)
	req, err := http.NewRequest("POST", url, bytes.NewReader([]byte{}))
	if err != nil {
		return fmt.Errorf("failed to create request: %w", err)
	}

	resp, err := c.httpClient.Do(req)
	if err != nil {
		return fmt.Errorf("failed to create folder: %w", err)
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusOK && resp.StatusCode != http.StatusCreated {
		return fmt.Errorf("create folder failed with status: %d", resp.StatusCode)
	}

	return nil
}

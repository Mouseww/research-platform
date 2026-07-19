import http from 'k6/http';
import { check, group, sleep } from 'k6';
import { Rate } from 'k6/metrics';

// 自定义指标
const errorRate = new Rate('errors');

// 测试配置
export const options = {
  stages: [
    { duration: '30s', target: 10 },   // 预热：10 个并发用户
    { duration: '1m', target: 50 },    // 增长到 50 个用户
    { duration: '2m', target: 100 },   // 增长到 100 个用户
    { duration: '1m', target: 200 },   // 峰值：200 个用户
    { duration: '30s', target: 0 },    // 冷却
  ],
  thresholds: {
    http_req_duration: ['p(95)<500'], // 95% 的请求应在 500ms 内完成
    http_req_failed: ['rate<0.05'],    // 错误率应低于 5%
    errors: ['rate<0.1'],              // 自定义错误率低于 10%
  },
};

// 配置
const BASE_URL = __ENV.BASE_URL || 'http://localhost:8080';
const API_URL = `${BASE_URL}/api`;

// 辅助函数：生成随机字符串
function randomString(length) {
  const charset = 'abcdefghijklmnopqrstuvwxyz0123456789';
  let result = '';
  for (let i = 0; i < length; i++) {
    result += charset[Math.floor(Math.random() * charset.length)];
  }
  return result;
}

// 辅助函数：生成随机邮箱
function randomEmail() {
  return `loadtest-${randomString(10)}@example.com`;
}

// 测试场景：用户注册和登录
export default function () {
  const email = randomEmail();
  const password = 'Test123456!';
  const fullName = `Load Test User ${randomString(5)}`;
  let authToken = '';

  // ==============================
  // 1. 健康检查
  // ==============================
  group('Health Check', function () {
    const res = http.get(`${BASE_URL}/health`);
    check(res, {
      'health check status is 200': (r) => r.status === 200,
      'health check response time < 50ms': (r) => r.timings.duration < 50,
    }) || errorRate.add(1);
  });

  sleep(1);

  // ==============================
  // 2. 用户注册
  // ==============================
  group('User Registration', function () {
    const payload = JSON.stringify({
      email: email,
      password: password,
      full_name: fullName,
      role: 'Researcher',
    });

    const params = {
      headers: { 'Content-Type': 'application/json' },
    };

    const res = http.post(`${API_URL}/auth/register`, payload, params);
    
    check(res, {
      'registration status is 200 or 201': (r) => [200, 201].includes(r.status),
      'registration response time < 500ms': (r) => r.timings.duration < 500,
      'registration returns access_token': (r) => {
        try {
          const body = JSON.parse(r.body);
          return body.access_token !== undefined;
        } catch (e) {
          return false;
        }
      },
    }) || errorRate.add(1);

    // 提取 token
    try {
      const body = JSON.parse(res.body);
      authToken = body.access_token;
    } catch (e) {
      console.error('Failed to parse registration response');
    }
  });

  sleep(1);

  // ==============================
  // 3. 用户登录
  // ==============================
  group('User Login', function () {
    const payload = JSON.stringify({
      email: email,
      password: password,
    });

    const params = {
      headers: { 'Content-Type': 'application/json' },
    };

    const res = http.post(`${API_URL}/auth/login`, payload, params);
    
    check(res, {
      'login status is 200': (r) => r.status === 200,
      'login response time < 300ms': (r) => r.timings.duration < 300,
      'login returns access_token': (r) => {
        try {
          const body = JSON.parse(r.body);
          return body.access_token !== undefined;
        } catch (e) {
          return false;
        }
      },
    }) || errorRate.add(1);

    // 更新 token（以防注册失败）
    try {
      const body = JSON.parse(res.body);
      if (body.access_token) {
        authToken = body.access_token;
      }
    } catch (e) {
      console.error('Failed to parse login response');
    }
  });

  sleep(1);

  // 如果没有 token，跳过后续测试
  if (!authToken) {
    console.error('No auth token available, skipping authenticated tests');
    return;
  }

  // ==============================
  // 4. 获取用户信息
  // ==============================
  group('Get User Profile', function () {
    const params = {
      headers: {
        'Authorization': `Bearer ${authToken}`,
      },
    };

    const res = http.get(`${API_URL}/users/me`, params);
    
    check(res, {
      'profile status is 200': (r) => r.status === 200,
      'profile response time < 200ms': (r) => r.timings.duration < 200,
      'profile contains email': (r) => {
        try {
          const body = JSON.parse(r.body);
          return body.email === email;
        } catch (e) {
          return false;
        }
      },
    }) || errorRate.add(1);
  });

  sleep(1);

  // ==============================
  // 5. 创建项目
  // ==============================
  group('Create Project', function () {
    const payload = JSON.stringify({
      name: `Load Test Project ${randomString(8)}`,
      description: 'A project created during load testing',
      research_field: '计算机科学',
    });

    const params = {
      headers: {
        'Authorization': `Bearer ${authToken}`,
        'Content-Type': 'application/json',
      },
    };

    const res = http.post(`${API_URL}/projects`, payload, params);
    
    check(res, {
      'project creation status is 200 or 201': (r) => [200, 201].includes(r.status),
      'project creation response time < 1s': (r) => r.timings.duration < 1000,
      'project has id': (r) => {
        try {
          const body = JSON.parse(r.body);
          return body.id !== undefined || body.project_id !== undefined;
        } catch (e) {
          return false;
        }
      },
    }) || errorRate.add(1);
  });

  sleep(1);

  // ==============================
  // 6. 获取项目列表
  // ==============================
  group('List Projects', function () {
    const params = {
      headers: {
        'Authorization': `Bearer ${authToken}`,
      },
    };

    const res = http.get(`${API_URL}/projects`, params);
    
    check(res, {
      'projects list status is 200': (r) => r.status === 200,
      'projects list response time < 300ms': (r) => r.timings.duration < 300,
      'projects list is array': (r) => {
        try {
          const body = JSON.parse(r.body);
          return Array.isArray(body);
        } catch (e) {
          return false;
        }
      },
    }) || errorRate.add(1);
  });

  sleep(1);

  // ==============================
  // 7. 获取可用 Agents
  // ==============================
  group('List Available Agents', function () {
    const params = {
      headers: {
        'Authorization': `Bearer ${authToken}`,
      },
    };

    const res = http.get(`${API_URL}/agents`, params);
    
    check(res, {
      'agents list status is 200': (r) => r.status === 200,
      'agents list response time < 200ms': (r) => r.timings.duration < 200,
    }) || errorRate.add(1);
  });

  sleep(2);
}

// 压力测试场景
export function stressTest() {
  const res = http.get(`${BASE_URL}/health`);
  check(res, {
    'status is 200': (r) => r.status === 200,
  });
}

// 浸泡测试场景（长时间运行）
export function soakTest() {
  const email = `soak-${randomString(10)}@example.com`;
  const password = 'Test123456!';

  // 注册
  const registerPayload = JSON.stringify({
    email: email,
    password: password,
    full_name: 'Soak Test User',
    role: 'Researcher',
  });

  http.post(`${API_URL}/auth/register`, registerPayload, {
    headers: { 'Content-Type': 'application/json' },
  });

  sleep(5);

  // 登录
  const loginPayload = JSON.stringify({
    email: email,
    password: password,
  });

  const loginRes = http.post(`${API_URL}/auth/login`, loginPayload, {
    headers: { 'Content-Type': 'application/json' },
  });

  let authToken = '';
  try {
    const body = JSON.parse(loginRes.body);
    authToken = body.access_token;
  } catch (e) {
    return;
  }

  // 模拟真实用户行为
  for (let i = 0; i < 10; i++) {
    // 查看项目列表
    http.get(`${API_URL}/projects`, {
      headers: { 'Authorization': `Bearer ${authToken}` },
    });
    
    sleep(3);

    // 查看 Agents
    http.get(`${API_URL}/agents`, {
      headers: { 'Authorization': `Bearer ${authToken}` },
    });
    
    sleep(5);
  }
}

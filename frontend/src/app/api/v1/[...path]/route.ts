// API Proxy Route - 将所有 /api/v1/* 请求代理到后端
import { NextRequest, NextResponse } from 'next/server';

const BACKEND_URL = process.env.BACKEND_URL || 'http://backend:8000';

// 对话/Agent 调用可能很长（文献检索 60s+）
export const maxDuration = 300;
export const dynamic = 'force-dynamic';

export async function GET(
  request: NextRequest,
  { params }: { params: { path: string[] } }
) {
  return proxyRequest(request, params.path, 'GET');
}

export async function POST(
  request: NextRequest,
  { params }: { params: { path: string[] } }
) {
  return proxyRequest(request, params.path, 'POST');
}

export async function PUT(
  request: NextRequest,
  { params }: { params: { path: string[] } }
) {
  return proxyRequest(request, params.path, 'PUT');
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: { path: string[] } }
) {
  return proxyRequest(request, params.path, 'DELETE');
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: { path: string[] } }
) {
  return proxyRequest(request, params.path, 'PATCH');
}

async function proxyRequest(
  request: NextRequest,
  path: string[],
  method: string
) {
  try {
    const targetPath = path.join('/');
    const searchParams = request.nextUrl.searchParams.toString();
    const targetUrl = `${BACKEND_URL}/api/v1/${targetPath}${searchParams ? `?${searchParams}` : ''}`;

    console.log(`[Proxy] ${method} ${targetUrl}`);

    // 准备请求头
    const headers: Record<string, string> = {};
    request.headers.forEach((value, key) => {
      // 跳过某些不应该转发的头
      if (!['host', 'connection', 'content-length'].includes(key.toLowerCase())) {
        headers[key] = value;
      }
    });

    // 准备请求体
    let body: any = undefined;
    if (['POST', 'PUT', 'PATCH'].includes(method)) {
      const contentType = request.headers.get('content-type');
      if (contentType?.includes('application/json')) {
        body = JSON.stringify(await request.json());
      } else if (contentType?.includes('multipart/form-data')) {
        body = await request.formData();
        // 让 fetch 自己设 boundary
        delete headers['content-type'];
        delete headers['Content-Type'];
      } else {
        body = await request.text();
      }
    }

    // 发送请求到后端（长超时，避免 CRISPR 文献检索等被 60s 截断）
    const controller = new AbortController();
    const timeoutMs = 300000; // 5 min
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    let response: Response;
    try {
      response = await fetch(targetUrl, {
        method,
        headers,
        body,
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timer);
    }

    // 读取响应
    const responseHeaders: Record<string, string> = {};
    response.headers.forEach((value, key) => {
      // 过滤 hop-by-hop / 可能冲突的头
      if (['transfer-encoding', 'connection', 'keep-alive'].includes(key.toLowerCase())) return;
      responseHeaders[key] = value;
    });

    const data = await response.text();

    // 返回响应
    return new NextResponse(data, {
      status: response.status,
      headers: responseHeaders,
    });
  } catch (error: any) {
    console.error('[Proxy Error]', error);
    const aborted = error?.name === 'AbortError';
    return NextResponse.json(
      {
        error: aborted ? 'Proxy timeout' : 'Proxy request failed',
        message: aborted
          ? '后端处理超时（文献检索/Agent 响应较慢），请稍后重试或换更短的问题'
          : String(error),
      },
      { status: aborted ? 504 : 502 }
    );
  }
}

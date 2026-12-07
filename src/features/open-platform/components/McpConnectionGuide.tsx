import { useState } from 'react';
import { Alert, Button, Collapse, Input, Space, message } from 'antd';
import { buildApiUrl } from '../../../shared/api/httpClient';
import { diagnoseApiKey } from '../api/apiKeyApi';
import { resolveMcpEndpoint } from '../endpoint';

export function McpConnectionGuide() {
  const endpoint = resolveMcpEndpoint(
    import.meta.env.VITE_MCP_PUBLIC_URL || buildApiUrl('/mcp'),
    import.meta.env.PROD,
  );
  const [secret, setSecret] = useState('');
  const [pending, setPending] = useState(false);
  const [result, setResult] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [messageApi, messageContext] = message.useMessage();
  const serviceName = 'demand_workbench';
  const config = endpoint.url
    ? `[mcp_servers.${serviceName}]\nurl = ${JSON.stringify(endpoint.url)}\nbearer_token_env_var = "DEMAND_WORKBENCH_API_KEY"`
    : '';
  const command = `curl ${"'" + endpoint.url?.replace(/'/g, "'\\''") + "'"} -H "Authorization: Bearer $DEMAND_WORKBENCH_API_KEY" -H 'Content-Type: application/json' -H 'Accept: application/json, text/event-stream' --data '{"jsonrpc":"2.0","id":1,"method":"tools/list","params":{}}'`;
  async function copy(text: string, name: string) {
    try {
      await navigator.clipboard.writeText(text);
      void messageApi.success({ content: `${name}已复制`, duration: 2, key: 'mcp-copy' });
    } catch {
      void messageApi.error({ content: '复制失败，请手动复制', duration: 3, key: 'mcp-copy' });
    }
  }
  async function diagnose() {
    const value = secret;
    setSecret('');
    setPending(true);
    setResult(null);
    try {
      const data = await diagnoseApiKey(value);
      setResult({
        type: 'success',
        text: `服务端验证通过，工具：${data.tools.join('、') || '无'}。请求编号：${data.requestNo}`,
      });
    } catch (error) {
      setResult({ type: 'error', text: error instanceof Error ? error.message : '验证失败' });
    } finally {
      setPending(false);
    }
  }
  return (
    <section className="api-key-guide" aria-labelledby="mcp-guide-title">
      {messageContext}
      <h4 id="mcp-guide-title">MCP 服务配置</h4>
      {endpoint.error ? (
        <Alert type="error" showIcon title={endpoint.error} />
      ) : (
        <>
          <dl className="mcp-service-details">
            <div>
              <dt>服务名称</dt>
              <dd>
                <code>{serviceName}</code>
              </dd>
            </div>
            <div>
              <dt>接入方式</dt>
              <dd>Streamable HTTP</dd>
            </div>
            <div>
              <dt>认证方式</dt>
              <dd>Bearer API 密钥</dd>
            </div>
          </dl>
          <p className="mcp-config-note">
            在 Codex 运行环境中设置 <code>DEMAND_WORKBENCH_API_KEY</code>，再将以下配置加入{' '}
            <code>config.toml</code>。
          </p>
          <div className="mcp-code">
            <div className="mcp-code-toolbar">
              <span>config.toml</span>
              <Button size="small" onClick={() => void copy(config, '配置')}>
                复制配置
              </Button>
            </div>
            <pre>{config}</pre>
          </div>
        </>
      )}
      <Collapse
        ghost
        className="mcp-diagnostic-collapse"
        items={[
          {
            key: 'diagnostic',
            label: '连接诊断',
            children: (
              <div className="mcp-diagnostic">
                <Button disabled={!endpoint.url} onClick={() => void copy(command, '检查命令')}>
                  复制客户端检查命令
                </Button>
                <p className="mcp-caption">
                  在 Codex 所在机器执行，使用已设置的密钥环境变量检查网络。
                </p>
                <h4>验证本人密钥</h4>
                <p>检查密钥是否有效及服务端可用工具，不会修改笔记内容。</p>
                <Space.Compact className="mcp-diagnostic-input">
                  <Input.Password
                    aria-label="待诊断密钥"
                    autoComplete="off"
                    value={secret}
                    onChange={(e) => {
                      setSecret(e.target.value);
                      setResult(null);
                    }}
                    placeholder="粘贴本人密钥，仅用于本次验证"
                    disabled={pending}
                  />
                  <Button
                    loading={pending}
                    disabled={!secret.trim()}
                    onClick={() => void diagnose()}
                  >
                    验证密钥
                  </Button>
                </Space.Compact>
                <p className="mcp-caption">
                  密钥在请求发起后清除。服务端验证通过，不代表客户端到公网地址的网络已连通。
                </p>
                {result && <Alert type={result.type} showIcon title={result.text} />}
              </div>
            ),
          },
        ]}
      />
    </section>
  );
}

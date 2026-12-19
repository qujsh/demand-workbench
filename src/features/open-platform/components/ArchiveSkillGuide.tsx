import { Typography } from 'antd';
import { ExternalLink } from 'lucide-react';

const repository = 'https://github.com/qujsh/demand-workbench-skills';
const installCommand =
  'npx skills add qujsh/demand-workbench-skills --skill demand-workbench-archive -a codex -g';
const macCommands = [
  'archive_script="$HOME/.codex/skills/demand-workbench-archive/scripts/archive.py"',
  'python3 "$archive_script" set-key',
  'python3 "$archive_script" enable --url https://api.freeligo.com/mcp',
  'python3 "$archive_script" check --force',
].join('\n');

export function ArchiveSkillGuide() {
  return (
    <section className="api-key-skill" aria-labelledby="archive-skill-title">
      <div className="api-key-skill-heading">
        <h4 id="archive-skill-title">归档 Skill</h4>
        <Typography.Link href={repository} target="_blank" rel="noopener noreferrer">
          github.com/qujsh/demand-workbench-skills
          <ExternalLink size={14} aria-hidden="true" />
        </Typography.Link>
      </div>
      <h5>安装 Skill</h5>
      <div className="mcp-code">
        <pre>
          <code>{installCommand}</code>
        </pre>
      </div>
      <p>安装后重启 Codex。</p>
      <h5>macOS 钥匙串配置</h5>
      <p>
        在构想台创建具备 <code>notes:create</code> 和 <code>notes:upload</code> 权限的 API
        密钥，再在项目目录的终端依次执行以下命令。执行 <code>set-key</code>{' '}
        时，在隐藏输入提示中粘贴密钥。
      </p>
      <div className="mcp-code">
        <pre>
          <code>{macCommands}</code>
        </pre>
      </div>
      <p>
        如果安装到了其他位置，将第一行改为脚本的实际路径。看到 <code>ready=true</code>{' '}
        即通过连接检查。
      </p>
      <h5>Windows 配置</h5>
      <p>配置说明待补充。</p>
    </section>
  );
}

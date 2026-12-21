# 手动发布和停止发布界面原型

## 在 GitHub 选项目和端口

共享服务器的访问 IP 为 `120.76.63.237`，仅开放 `8095`、`8096` 和 `8080` 三个网站端口，**最多同时部署 3 个原型站点**。每个端口只能部署一个站点，酒店双端共用一个端口，算一个站点。

打开 [GitHub Actions → 发布界面原型](https://github.com/AdventSun/Software-Product-Design/actions/workflows/deploy-hotel.yml)，点击 **Run workflow**，选择 `main` 分支和「项目和原型文件夹」，填写「网站端口」后运行。即使表单允许填写其他端口，也请只用下表中的端口。

| 网站端口 | 可部署的原型 | 浏览器访问示例 |
| --- | --- | --- |
| `8095` | 任一原型，例如实验室管理系统 | <http://120.76.63.237:8095/> |
| `8096` | 任一原型，例如活动小组管理系统 | <http://120.76.63.237:8096/> |
| `8080` | 仅限酒店日常订房管理系统（双端） | [管理端](http://120.76.63.237:8080/admin/) · [客人端](http://120.76.63.237:8080/guest/) |

- **选择端口**时，酒店单端和其他项目只能使用 `8095` 或 `8096`。如果两个端口都已占用，请先[停止不再使用的站点](#停止发布和恢复)，等端口释放后再部署。
- **酒店双端**也可部署到 `8095` 或 `8096`，访问路径仍为 `/admin/` 和 `/guest/`。演示酒店订单联动时请使用同一浏览器和同一端口，跨端口访问会使用不同的浏览器存储。
- **重新发布**同一目标到相同端口会更新页面。换端口会增加一个独立站点，原端口继续提供原版本。其他服务或不同目标已使用的端口会被拒绝。
- **发布范围**仅限远程 `main` 中所选目录的独立 HTML。推送、合并不会触发部署。没有首页的目录不会出现在菜单中。

## 停止发布和恢复

1. 打开 [Actions → 停止发布界面原型](https://github.com/AdventSun/Software-Product-Design/actions/workflows/stop-prototype.yml)，点 **Run workflow**，选 `main`，选择发布时的项目并填写原网站端口。例如，要撤下实验室在 `8095` 的站点，选「实验室管理系统/界面原型」，填写 `8095`。可在原发布运行的标题中核对这两项。
2. 运行成功后，端口即可复用。其他端口继续服务，服务器保留页面版本。要恢复时，在「发布界面原型」中重新发布同一项目到空闲的原端口，使用的是本次所选 `main` 的页面。

同一端口的发布与停止会排队执行。若发布仍在运行，停止工作流会等它结束后再下线。已停止的站点可重复执行，若端口已由其他项目或服务使用，操作会被拒绝。**改名、移动或删除原型目录前请先停止相关站点**，否则原项目会从两个菜单中移除。

酒店双端的 `8080` 会同时停用管理端和客人端。服务器只接受原初始化说明中的 `hotel-prototype.conf`，包括仅监听 `127.0.0.1:8080` 的版本。自定义配置、符号链接或项目不匹配时会拒绝变更。若另有反向代理，工作流只停用源站端口。

## 以后新增项目

在仓库根目录下按以下任一结构放置页面。每个包含 `index.html` 的原型目录都会成为独立选项，酒店双端保留额外的合并发布选项。

```text
新项目/界面原型/index.html
新项目/界面原型/管理端/v1/index.html
新项目/界面原型/手机端/v2/index.html
```

1. 检查该目录的 HTML。非隐藏的同级 `.html` 文件会一起发布，文件名支持文字、数字、下划线和短横线。请把内部资料移出该目录。页面应内嵌样式、脚本和图片，子目录和外部资源文件不会打包。
2. 把新项目的首页和同目录页面加入 Git 暂存区，正常提交。已安装的 [pre-commit 钩子](../.github/hooks/pre-commit)会按暂存的入口刷新菜单，自动把菜单改动放进同一次提交。改名、移动、删除入口也会同步。
3. 将改动合并到 `main`，重新打开 **Run workflow**，在下拉框选新项目，从 `8095` 和 `8096` 中选一个空闲端口并运行。新项目无需登记服务器标识。目录改名后标识会变化，原端口仍属于原站点。

单页最多 16 MiB，整包最多 100 页，解压后不超过 96 MiB。酒店 8080 沿用原有 17 页清单。

[GitHub 手动运行表单](https://docs.github.com/en/actions/reference/workflows-and-actions/workflow-syntax#onworkflow_dispatchinputsinput_idoptions)从工作流文件读取选项，所以菜单在提交时生成。隐藏目录、启动脚本、验收资料和符号链接不会作为入口。

**换电脑或新克隆时**，在仓库根目录安装一次钩子。若已配置自定义 `core.hooksPath` 或已有钩子，请把这里的脚本接入原钩子，保留原有逻辑。

```bash
hook=$(git rev-parse --git-path hooks/pre-commit)
if ! git config --get core.hooksPath && [ ! -e "$hook" ] && [ ! -L "$hook" ]; then
  install -m 755 .github/hooks/pre-commit "$hook"
fi
```

网页直接添加文件或跳过本地钩子时，需要在本地同步最新代码后手动刷新一次。先将首页加入暂存区，再运行以下命令，检查工作流差异并一起提交。

```bash
python3 -B .github/scripts/sync_prototypes.py
git diff -- .github/workflows/deploy-hotel.yml .github/workflows/stop-prototype.yml
```

Mac 上如果使用了其他架构的 Python，可将命令中的 `python3` 换成 `/usr/bin/python3`。加 `--check` 可只检查菜单。

## 工作流和 Python 脚本

| 文件 | 用途 |
| --- | --- |
| [deploy-hotel.yml](../.github/workflows/deploy-hotel.yml) | 定义项目下拉菜单和网站端口，限制发布分支，依次调用打包和上传脚本 |
| [stop-prototype.yml](../.github/workflows/stop-prototype.yml) | 手动选择已发布的项目和网站端口，从 main 停止发布 |
| [prototypes.py](../.github/scripts/prototypes.py) | 识别原型目录，生成站点标识，检查端口和所选入口 |
| [sync_prototypes.py](../.github/scripts/sync_prototypes.py) | 按 Git 暂存的首页列表同步两个工作流的项目下拉框 |
| [build_prototype.py](../.github/scripts/build_prototype.py) | 检查 HTML，生成 XZ 发布包，酒店 8080 额外生成兼容 ZIP |
| [upload_prototype.py](../.github/scripts/upload_prototype.py) | 确认服务器支持所选目标，上传一个压缩包，核对回执并写入运行摘要 |
| [stop_prototype.py](../.github/scripts/stop_prototype.py) | 请求停用指定项目和端口，核对回执并写入运行摘要 |
| [prototype_ssh.py](../.github/scripts/prototype_ssh.py) | 为发布和停止发布准备临时密钥并启用 SSH 主机公钥校验 |

脚本在 GitHub 的 Ubuntu 运行器上使用 Python 3 标准库和系统 SSH，无需安装第三方 Python 包。只有上传和停止发布步骤接收 SSH 密钥。增删普通页面后重新发布即可。若要改变酒店 8080 的固定清单，需要同步调整打包脚本的 `LEGACY_PAGES` 和原接收程序。

## 现有酒店服务器一次性升级

本节供服务器管理员首次配置或升级时使用。请先将两个工作流合并到 `main`。如果只向酒店双端的 8080 发布，可沿用原配置。使用其他端口或停止发布任一站点时，都需要安装新版受限 SSH 接收程序。已装过旧版多项目发布的服务器也需要升级，无需新增 GitHub 密钥。

1. 在服务器管理控制台确认原酒店部署可用，且没有正在运行的发布任务。脚本适用于原有 Ubuntu、系统 Nginx、`hotel-deploy` 账号和 `/usr/local/lib/hotel-prototype.py` 配置。新服务器需先按[原酒店初始化说明](https://github.com/AdventSun/Software-Product-Design/blob/84bc741e6deeef3b6e1157229e555973e8f9e6c2/酒店日常订房管理系统/部署/README.md)完成基础设置。若使用 `useradd --create-home` 新建了专用账号，确认目录只用于部署后，执行 `sudo chown root:root /home/hotel-deploy` 和 `sudo chmod 755 /home/hotel-deploy`，防止部署账号替换受限 SSH 入口。
2. 在 **Ubuntu 服务器的 root 终端**粘贴并执行[安装多项目发布.sh](安装多项目发布.sh)全文，或者将该文件复制到服务器后执行 `sudo bash 安装多项目发布.sh`。首次安装和旧版升级共用这个脚本。看到「支持停止发布」即可。已安装多项目发布时，脚本会核对已有程序和 sudo 规则，仅替换已知版本的两个程序，保留密钥和现有站点。
3. 在云安全组和主机防火墙中，仅向需要评审的来源 IP 放行网站端口 `8095`、`8096` 和 `8080`。若永久停用某个端口，请手动收回放行。新站点使用 HTTP 和演示数据，请勿录入真实住客信息。工作流不会更改防火墙。
4. 手动运行工作流，发布成功后打开上表中对应端口的链接。在服务器上可用 `curl -I http://127.0.0.1:8095/` 核查部署在 `8095` 的实验室入口。若本机成功而外部无法访问，检查公网地址、安全组和防火墙。

沿用 `hotel-demo` 中的 `HOTEL_SSH_HOST`、`HOTEL_SSH_KEY`、`HOTEL_HOST_KEY` 和 SSH 连接端口 `HOTEL_SSH_PORT`（默认 22）。网站端口每次运行时指定。无需更换密钥或修改 `HOTEL_URL`。建议在 GitHub 环境中仅允许 `main` 部署。

## 服务端会改动什么

- 安装脚本备份 `/home/hotel-deploy/.ssh/authorized_keys` 为同目录的 `authorized_keys.before-prototypes`，将部署公钥的受限命令切换到 `/usr/local/lib/prototype-receive`。原酒店入口继续调用已有接收程序。其他目标必须核对服务器回传的站点和端口后才发送压缩包。
- `/etc/sudoers.d/prototype-listen` 仅授权部署账号免密调用固定的无参数程序 `/usr/local/sbin/prototype-listen`。它再次检查站点和端口，串行创建 `/etc/nginx/conf.d/prototype-端口.conf`，运行 `nginx -t` 后重载。已有配置须与当前目标完全一致。部署账号无法通过该入口提交自定义 Nginx 配置或执行任意命令。
- 页面保存在 `/srv/prototype-sites/站点标识/端口/`。每次发布通过 `current` 切换版本，以部署账号从本机 HTTP 逐字节核对首页。检查失败时恢复上一版，并撤销本次新增的监听。每个站点保留最近两个成功版本。
- 停止发布时，服务器逐字核对目标配置，移出 Nginx 加载范围，执行 `nginx -t`、重载并用 `ss` 确认端口释放。检查失败会尝试恢复原配置。成功后删除普通端口的自动生成配置，保留页面目录。酒店 8080 的配置以 `hotel-prototype.conf.stopped` 保留，下次发布时沿用原程序解包，恢复原监听范围并校验两个入口。

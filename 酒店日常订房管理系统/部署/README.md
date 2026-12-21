# 手动发布酒店原型

配置一次后，进入 [Actions → 发布酒店原型](https://github.com/AdventSun/Software-Product-Design/actions/workflows/deploy-hotel.yml)，点击 **Run workflow** 并选择 `main`。也可以在 Mac 的 Finder 中双击 [发布并打开酒店原型.command](发布并打开酒店原型.command)，脚本会等待本次运行成功并打开两个标签页。平常只看原型，直接打开下表的网址即可。

| 入口 | 源目录 | 访问地址示例 |
| --- | --- | --- |
| 前台与店长 | `界面原型/管理Web端/v1` | `https://hotel.example.com/admin/` |
| 客人手机端 | `界面原型/客人手机端/v2` | `https://hotel.example.com/guest/` |

只发布 GitHub 上 `main` 分支的 17 个 HTML 页面。普通推送、合并以及双击原来的「原型编辑器」均不会触发部署。HTML 内含业务标注和演示数据，建议仅向评审人员开放。两端通过同一浏览器配置、同一协议、主机和端口下的 IndexedDB 共享订单，电脑和真实手机之间不会同步。请只使用虚拟信息。

## 工作流结构

| 文件 | 负责的步骤 |
| --- | --- |
| [deploy-hotel.yml](../../.github/workflows/deploy-hotel.yml) | 手动触发、校验分支、配置环境和超时、按顺序调用两个本地 Action |
| [build-hotel/action.yml](../../.github/actions/build-hotel/action.yml) | 按清单检查 HTML，用 7z、zip 和 xz 打包，输出本次构建的临时目录 |
| [upload-hotel/action.yml](../../.github/actions/upload-hotel/action.yml) | 使用 Bash 和内嵌的 Node.js 代码选择压缩包、监控 SSH 传输并检查服务器回执 |

两个 Action 在同一个 Ubuntu 运行器中执行。打包步骤通过 `steps.build.outputs.directory` 传递文件位置，只有上传步骤接收 SSH 密钥。GitHub 端无需安装 Python 依赖。服务器继续通过受限命令运行已安装的接收程序，负责验证文件、切换版本和回滚。**已经成功发布过的服务器无需重新初始化。**

## 1. 首次安装时准备部署密钥和服务器接收程序

以下示例使用 Ubuntu、系统 Nginx、Python 3 和 SSH。准备一个可以执行 sudo 的管理账号。GitHub 托管的运行器需要能通过 SSH 到达服务器。如果只有内网地址，需要先配置可达的运行器或私有网络。

在完整克隆的仓库根目录执行。命令从 Git 历史提取[已验证的服务器接收程序](https://github.com/AdventSun/Software-Product-Design/blob/425ed7ad9279bea25b0e69454a5bd10ab6550fad/酒店日常订房管理系统/部署/hotel.py)，只在首次安装或升级服务器时需要。浅克隆缺少历史时可从链接下载原始文件。将示例主机、端口和管理账号替换为实际值，后续 Mac 命令沿用这个终端。首次 SSH 连接时，通过服务器控制台核对主机指纹。

```bash
host=hotel.example.com
port=22
admin=ubuntu
key="$HOME/.ssh/hotel_actions"
mkdir -p "$HOME/.ssh"
ssh-keygen -t ed25519 -N '' -C 'github-hotel' -f "$key"
scp -P "$port" "$key.pub" "${admin}@${host}:hotel_actions.pub"
receiver=$(mktemp)
git cat-file blob 9d9df3c8cb0c429af3107db41de179c1c2b0d4a2 > "$receiver" &&
  scp -P "$port" "$receiver" "${admin}@${host}:hotel-prototype.py"
ssh -p "$port" "$admin@$host"
```

若密钥文件已存在，请使用原来的专用密钥或换一个新文件名。私钥保留在 Mac 上，并配置到 GitHub 环境密钥中。服务器只接收公钥。

## 2. 在服务器配置接收程序和 Nginx

以下命令用于首次安装。先确认 `hotel-deploy`、`/srv/hotel-prototype`、`hotel-prototype.conf` 和端口 8080 未被其他服务使用。发布程序会清理专用目录下较旧的 `release-*` 版本。若已有 Nginx，沿用现有安装。

```bash
sudo apt-get update
sudo apt-get install -y nginx python3
sudo useradd --create-home --user-group --shell /bin/bash hotel-deploy
sudo install -d -o hotel-deploy -g hotel-deploy -m 755 /srv/hotel-prototype
echo 'c2af9ea04b85e43954d139a474e1e90e2ae854f2f288754e39b4154423db99c6  hotel-prototype.py' | sha256sum -c - &&
  sudo install -o root -g root -m 644 hotel-prototype.py /usr/local/lib/hotel-prototype.py
sudo install -d -o root -g root -m 755 /home/hotel-deploy/.ssh
printf 'restrict,command="/usr/bin/python3 -I /usr/local/lib/hotel-prototype.py publish" %s\n' \
  "$(cat hotel_actions.pub)" | sudo tee /home/hotel-deploy/.ssh/authorized_keys >/dev/null
sudo chmod 644 /home/hotel-deploy/.ssh/authorized_keys

sudo tee /etc/nginx/conf.d/hotel-prototype.conf >/dev/null <<'NGINX'
server {
    listen 8080;
    server_name _;
    root /srv/hotel-prototype/current;
    index index.html;
    charset utf-8;
    gzip on;
    gzip_comp_level 5;
    open_file_cache off;
    add_header Cache-Control "no-cache";
    add_header X-Robots-Tag "noindex, nofollow" always;
    location = / { absolute_redirect off; return 302 /admin/; }
    location / { try_files $uri $uri/ =404; }
}
NGINX
sudo nginx -t && sudo systemctl enable --now nginx && sudo systemctl reload nginx
exit
```

该 SSH 密钥只能运行接收程序。没有 SSH shell、端口转发或 sudo 权限。Nginx 在本机的 `127.0.0.1:8080` 上接受发布检查。首次发布前访问会返回 404。

如果已有 HTTPS 域名，可将独立子域名反向代理到 `http://127.0.0.1:8080`，并将上面的监听改成 `listen 127.0.0.1:8080;`。如果临时用 `http://服务器IP:8080`，请在安全组和防火墙中把 8080 限制到评审人员的来源 IP。发布检查需要允许本机访问。

## 3. 配置 GitHub

1. 在[仓库的 Environments](https://github.com/AdventSun/Software-Product-Design/settings/environments) 新建 `hotel-demo`，将部署分支限制为 `main`。确认仓库已启用 Actions 并允许使用官方的 `actions/checkout`。私有仓库需确认当前套餐[支持部署环境](https://docs.github.com/en/actions/how-tos/deploy/configure-and-manage-deployments/manage-environments)。
2. 在 Mac 执行下方命令。已登录 GitHub CLI 时可跳过 `gh auth login`。将 `site` 改成浏览器实际可访问的网站根地址，不含 `/admin/`、`/guest/` 或其他路径。未配置 HTTPS 时可以用 `site="http://$host:8080"`。

```bash
gh auth login
repo=AdventSun/Software-Product-Design
site=https://hotel.example.com
gh secret set HOTEL_SSH_HOST --repo "$repo" --env hotel-demo --body "$host"
gh secret set HOTEL_SSH_KEY --repo "$repo" --env hotel-demo < "$key"
host_key=$(ssh -p "$port" "$admin@$host" 'cat /etc/ssh/ssh_host_ed25519_key.pub') && \
  gh secret set HOTEL_HOST_KEY --repo "$repo" --env hotel-demo --body "$host_key"
gh variable set HOTEL_SSH_PORT --repo "$repo" --body "$port"
gh variable set HOTEL_URL --repo "$repo" --body "$site"
```

三个密钥属于 `hotel-demo` 环境，其中 `HOTEL_HOST_KEY` 是从可信管理连接取得的服务器主机公钥。SSH 端口为 22 时可以省略 `HOTEL_SSH_PORT`。只从网页触发时可以省略 `HOTEL_URL`，双击脚本需要从[仓库的 Actions Variables](https://github.com/AdventSun/Software-Product-Design/settings/variables/actions) 读取这个变量。

## 4. 合并到 main，再手动发布

如果修改了原型或工作流，先把改动推送到 `dev`，在 GitHub [创建从 dev 到 main 的合并请求](https://github.com/AdventSun/Software-Product-Design/compare/main...dev)，检查变更并合并。工作流进入默认分支后才可[手动运行](https://docs.github.com/en/actions/how-tos/manage-workflow-runs/manually-run-a-workflow)。

- **Mac** 在 Finder 双击 `发布并打开酒店原型.command`。终端会显示本次运行的链接，发布成功后自动打开双端。
- **GitHub 网页** 进入 [Actions → 发布酒店原型](https://github.com/AdventSun/Software-Product-Design/actions/workflows/deploy-hotel.yml)，点击 **Run workflow**，选择 **main** 并运行。成功后手动访问两个网址。
- **验证联动** 在管理端用 `13800000001` 代客订房，在同一浏览器的客人端用该号码和演示验证码登录，核对订单号。

## 已安装旧版接收程序的服务器

合并后可直接从 `main` 新建一次运行。SSH 连接开始后，运行器最多等待 10 秒确认接收程序支持 XZ。没有收到声明时会自动发送兼容 ZIP。每次运行只上传一个文件，保留原有密钥、部署账号和 Nginx 配置。

若发布日志已显示 `发送 hotel.zip.xz`，无需升级。若仅支持 ZIP，按第 1 节提取接收程序并将其上传为 `hotel-prototype.py`。在没有发布任务运行时，进入服务器上文件所在目录，核对校验值后再替换。已经调整过本机校验端口或页面清单的服务器，需先对照现有配置。

```bash
echo 'c2af9ea04b85e43954d139a474e1e90e2ae854f2f288754e39b4154423db99c6  hotel-prototype.py' | sha256sum -c - &&
  sudo install -o root -g root -m 0644 hotel-prototype.py /usr/local/lib/hotel-prototype.py.new &&
  sudo mv -T /usr/local/lib/hotel-prototype.py.new /usr/local/lib/hotel-prototype.py
```

下一次发布若看到 `发送 hotel.zip.xz`，说明双方已启用整包压缩。接收程序同时兼容旧工作流发送的 ZIP。

## 发布失败时

工作流总时限为 30 分钟。发送期间每约 15 秒显示本地写入 SSH 的进度。100% 表示数据已交给 SSH，只有收到服务器的成功回执才能确认发布。新版接收程序还会输出实际收到的字节数和两个入口的校验进度。

| 现象 | 检查项 |
| --- | --- |
| 找不到工作流或无法运行 | 检查默认分支中的工作流、Actions 开关、当前账号的写权限和 `gh auth status`。 |
| SSH 超时或主机校验失败 | 检查运行器能否连接 SSH 端口、地址和主机公钥。主机密钥变更后先核实原因，再更新 `HOTEL_HOST_KEY`。 |
| 连续 180 秒无法写入 SSH | 先查看服务器 SSH 日志和接收进程。若日志已有 `Accepted publickey`，已通过认证。检查链路与接收程序，慢链路优先升级接收程序。 |
| 等待发布回执超过 300 秒 | 检查服务器日志、`/srv/hotel-prototype/current` 及两个入口。仅有空文件 `publish.lock` 无法判断锁是否被占用，无需删除它。 |
| 返回的首页和发布内容不符 | 在服务器检查 `sudo nginx -t` 和 8080 对应的站点配置。接收程序用本机 HTTP 校验两个首页，失败时恢复旧版本，首次失败则撤销入口。 |
| 流水线成功但浏览器打不开 | 检查 `HOTEL_URL`、域名解析、反向代理、证书及防火墙。本机检查不涵盖外网链路。 |

以后修改现有 HTML，只需合并到 `main` 后再次手动发布。增删页面时同步更新 [打包 Action](../../.github/actions/build-hotel/action.yml) 的 `collect_pages` 清单和服务器 `/usr/local/lib/hotel-prototype.py` 的 `PAGES`。

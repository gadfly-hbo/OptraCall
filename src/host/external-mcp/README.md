# 受保护远端 MCP（E03 · Issue #155）

本模块是 OptraCall 原实例对外提供的**受保护远端 MCP 入口**：官方 `@modelcontextprotocol/sdk@1.32.2` 公开 `StreamableHTTPServerTransport`（按会话注册表）承载 `McpServer`，前置自实现的 OAuth 2.1 授权/资源服务器（`oauth.ts`）。本 README 是工程交付的部署/接入说明；**实际公网/设备部署须按用户指定环境与授权另行执行**（spec §7：本轮准备不开放端口、不复制资产、不部署）。

## 网络形态

```
外部 Agent（标准 MCP 客户端 / 预注册 Connector）
   │  HTTPS（生产由网关或本进程 TLS 终止）
   ▼
受保护入口 server.ts（仅白名单路径）
   ├─ GET  /.well-known/oauth-protected-resource        RFC 9728 资源元数据（公开）
   ├─ GET  /.well-known/oauth-protected-resource/mcp    同上（RFC 9728 路径后缀形态）
   ├─ GET  /.well-known/oauth-authorization-server      RFC 8414 授权服务器元数据（公开）
   ├─ GET/POST /authorize                               创建待批准授权请求（公开；绝不签发 code）
   ├─ POST /token                                       换令牌（RFC 6749 form 编码；授权码+PKCE S256，一次性）
   ├─ POST /approve                                     管理面批准（localhost Host+准确端口+Origin 白名单+管理令牌）
   └─ POST/GET/DELETE /mcp                              MCP Streamable HTTP（逐请求 Bearer）
```

白名单外一律 404；白名单路径方法不允许一律 405。**不把整 Host API 转公网**；主 Host API（`src/host/server.ts`）的 localhost/Origin 管理面守卫不受影响，本模块的 `/approve` 镜像同一守卫约定并额外要求管理令牌。

## OAuth 2.1 合同（spec §7 / integration-research §3）

- **预注册客户端**：登记由本地受信管理面注入（`clientId` / 精确 `redirectUris` / 可授予 `scopes` / 可选机密客户端 `clientSecret`）。不做任意动态注册（DCR 弃用）；WorkBuddy Connector 兼容走预注册 `oauth2_code` 路径。
- **公共授权页不能凭访问 URL 批准**：`/authorize` 只产生待批准请求（pending），响应永远不含 code；批准只能经管理面 `/approve`（守卫+令牌），对应真实部署中的本机管理 UI 确认步骤。
- **PKCE**：仅 S256；verifier 校验 RFC 7636 长度/字符集；`redirect_uri` 授权与换令牌两次逐字精确匹配。
- **令牌绑定**：访问令牌为 HMAC-SHA256 签名（`iss`/`aud`(=resource)/`sub`(=clientId principal)/`scope`/`iat`/`exp`/`jti`），逐请求校验签名→签发者→audience→有效期→撤销；签名密钥由受信管理面注入。
- **错误语义**：过期/无效/错 audience/错 issuer → **401**（`WWW-Authenticate: Bearer error="invalid_token", resource_metadata=…`）；scope 不足 → **403**（`insufficient_scope`）；每 principal 超限 → **429**（`Retry-After`）。
- **不接受透传**：其他资源签发的令牌按 audience 不匹配拒绝；**URL 携带 token 一律 400 拒绝**（含同时带合法 Authorization 头的情形）。
- **授权码一次性**：重放检测后撤销该 code 已签发的全部令牌（RFC 6749 §4.1.2），不牵连无关令牌。
- 本期仅 `authorization_code` 授权类型；refresh token 轮换属后续部署切片（E07），客户端重连时重新走授权。

## 会话与工具面

- 每个客户端 `initialize` 建立独立会话（`mcp-session-id`），SDK stateful transport 按会话注册表路由；未知会话 404，无会话 GET/DELETE 400。
- 产品工具面（R-W2 起由 bootstrap 装配，不再是缺省 `ping`）：`work.read/claim/renew/release/deliver`、`asset.catalog/read/read-source/trace`（真实 `OriginalAssetReader`，见下）、`delivery.begin/upload-chunk/commit`；同一 Bearer/白名单/限流接入。`registerTools` 缺省的 `ping` 仅在未走 bootstrap 的工程隔离传输检查里出现。
- 原资产读取（`original-asset-reader.ts`）不建第二资产库：enterprise/sap-metric/sap-method 沿 `SemanticContextService.query` 的精确 version/hash＋typed 降级语义，studio-source 沿 `studio.port(projectId,taskId,{analysisOnly:true})` 的 `read-source` 白名单；`reason`/`pack-read`/任何写 action 不进入本面。每调用复核服务端核验主体（AsyncLocalStorage 注入，自报身份无效）∩台账当前 active claim∩显式企业∩原 Studio 当前资格（`enterpriseScope.sourceAllowed` ∩ `enterpriseCatalog` eligible）；非共享 authority 不进目录、读取一律 `external_asset_authority_unsupported`。
- `/mcp` 每 principal 固定窗口限流默认 60s/240 次（可注入）；会话数量上限属部署切片。

## 产品启动装配（bootstrap.ts · R-W2）

本模块经 `createHost({ externalMcp: { tls, signingKey, managementApprovalToken, clients, port?, hostname? } })` 装配进产品启动（`src/host/server.ts`），**不再是手工构造函数拼装**：

1. `createExternalMcpBootstrap` 把 Host 的 `ExternalWorkStore` 台账、真实 `OriginalAssetReader`、交集裁定与 asset/work/delivery 工具面经 `registerTools` 注入 `createExternalMcpServer`；`/mcp`、两个 OAuth 发现路径与 `/authorize` `/token` `/approve` 随 Host 启动即可用（此前为 404 的缺口）。
2. `tls`（工程隔离自签或部署证书）、`signingKey`、`managementApprovalToken` 与预注册 `clients` 表一律由本地受信管理面注入；不进公共配置、不下发 UI、不放 secret。`port` 缺省 0（loopback 127.0.0.1；实际公网/设备部署属 E08，须用户另行授权）。
3. 生命周期：入口随 `createHost` 的 `ready`（台账 init 完成后）listen；`host.close()` 依次关闭 MCP 会话与 HTTPS 入口、取消 external-resume 的全部 retry timer（`createResumeTimerRegistry`），不悬挂句柄。主 Host `/api/external-dispatch/settings` 如实报告装配状态（available＋endpoint／starting／start_failed／未配置时 not_mounted），localhost/Origin 管理面守卫不变，不把整 Host API 转公网。

## 部署要点（实际公网另授权）

1. **入口**：产品路径即上文 `createHost({ externalMcp })`；OAuth 以实际绑定 origin 构造（`issuer=origin`，`resource=origin+"/mcp"`，audience 精确绑定）。生产也可由反向代理终止 TLS——网关只能转发上述白名单路径并保持 Host 头准确，不得转发整 Host API。
2. **预注册客户端**：在本地受信管理面维护登记表（经 `externalMcp.clients` 注入）；机密客户端 secret 只存服务端凭据管理，不进公共配置。
3. **令牌 audience**：客户端在授权与换令牌请求中携带 `resource=<入口 origin>/mcp`（RFC 8707）；缺失时绑定配置的受保护资源，错配直接拒绝。
4. **批准流**：真实部署将 `/authorize` 的 pending 接到本机管理 UI（经既有 localhost 守卫入口）展示目标客户端/redirect/scope，由用户确认后调 `/approve`；本模块不改这一顺序。
5. **密钥治理**：`signingKey` 与 `managementApprovalToken` 为受信管理面注入的部署密钥；泄露即轮换（重发客户端登记）。本仓库不保存真实密钥。
6. **未含项**：refresh token、会话配额、审计日志外发、多实例共享状态——按 E07/部署切片另行交付。

## 检查

- 单元+集成：`node --test tests/external-mcp-oauth.test.ts tests/external-mcp-server.test.ts`（自签 TLS、loopback 127.0.0.1:0、合成客户端；不触真实公网/账号）。
- 产品装配闭环：`node --test tests/external-mcp-bootstrap.test.ts`（真实 `createHost` 装配＋真实台账/原资产库＋通用 MCP 客户端经 TLS/OAuth 完成 claim→asset.read→delivery 分块保全、交集拒绝与生命周期关闭；studio-source 沿真实 Studio 正式版本读取）。
- 边界：`npm run check:agent-sessions`（MCP SDK 导入不在 Pi SDK 单入口规则内，与 trade-area-mcp 先例一致，无需例外）。

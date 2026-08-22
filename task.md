  请对 Recycle-Go 做一次“Google API 费用保护”修改。目标是防止开发测试期间意
  外超过 Google Maps Platform 免费额度，同时尽量不改变 Driver 的业务流程和路线算
  法结果。

  项目路径：
  C:\Users\IONIC\Desktop\Recycle-Go

  重要限制：
  1. 不要启动 App、模拟器或真机。
  2. 不要发送任何 Google Maps、Directions、Distance Matrix、Elevation、Vision 或
  Gemini 请求。
  3. 只能进行静态代码修改、TypeScript、ESLint 和离线测试。
  4. 当前工作区已有大量未提交修改和新增文件，必须保留，不能 reset、checkout 或覆
  盖用户改动。
  5. 不修改 Supabase 数据库、Cloud Console、API 配额或 Billing 设置。
  6. 不改变接单、拒单、队列、到达检测、聊天、重量确认、积分和交易逻辑。
  7. 不改变 Standard/Green TSP 排序算法及能耗公式；本任务只增加费用保护。

  当前已知问题：
  - lib/algorithms.ts 只有 Matrix 60 秒缓存。
  - Directions 和 Elevation 没有缓存或 in-flight deduplication。
  - Green 路线每个站点请求两次 Directions，并对多条候选路线分别请求 Elevation。
  - Driver 每移动约 100 米且至少间隔一分钟，会重新计算所有剩余 Green 路段。
  - request_received/建立队列期间也可能自动请求路线。
  - 没有单次会话调用上限。


  请完成以下修改：

  一、建立统一费用保护模块

  新增一个模块，例如：
  lib/googleApiCostGuard.ts

  它需要：
  - 分别统计当前 App 会话中的：
    - Matrix elements
    - Directions requests
    - Elevation requests
    - Vision requests
  - Matrix 必须按照 origins × destinations 计数，而不是 HTTP 请求数。
  - 默认开发测试上限：
    - Matrix：500 elements/session
    - Directions：100 requests/session
    - Elevation：100 requests/session
    - Vision：10 requests/session
  - 上限可以通过环境变量调整。
  - 提供全局 kill switch，例如：
    EXPO_PUBLIC_ENABLE_BILLABLE_GOOGLE_APIS=false
  - 默认在缺少明确配置时 fail closed，不允许静默继续发付费请求。
  - 达到上限时抛出明确的 BillableApiLimitError。
  - 导出只读 usage summary，方便 UI 显示。
  - 同一个被阻止的 API 不要不断重复弹窗。

  二、所有付费调用必须经过 guard

  覆盖：
  - lib/algorithms.ts 的 Distance Matrix 和 Elevation
  - lib/greenRouting.ts 的 Directions 和 Elevation
  - app/(tabs)/home.tsx 中直接调用 Directions 的 fetchRealRouteSteps
  - react-native-maps-directions 使用位置
  - lib/vision.ts 的 Cloud Vision fallback

  不能存在绕过 guard 的 Google REST 请求。

  三、增加缓存和并发去重

  Directions：
  - 按 origin、destination、waypoints、mode、avoidHighways、alternatives 建立稳
  定 cache key。
  - 增加 TTL cache，建议 5 分钟。
  - 相同 in-flight 请求必须复用同一个 Promise。

  Elevation：
  - 按标准化后的坐标或 encoded polyline 建立 cache key。
  - 增加 TTL cache，建议 10 分钟。
  - 相同 in-flight 请求必须复用。
  - 缓存命中不能再次消耗 guard 计数。

  保留现有 Matrix 缓存，并将计数放在真正发送 HTTP 请求之前；cache hit 不计数。

  四、限制 Green 模式的高费用刷新

  保持首次路线顺序计算逻辑不变，但：
  - request_received、选择 marker、逐个加入 queue 时，不要自动请求完整 Green 路
  线。
  - 只有用户明确点击 Start Route、Accept 或 Re-optimize 后才允许首次付费计算。
  - Driver 正在 driving 时，只重新获取当前 activeJob 路段。
  - 不要在每次位置刷新时重新请求所有 activeQueue 剩余站点。
  - 完成当前站点并切换 activeJob 后，再请求下一路段。
  - Driver marker 仍然实时移动。
  - 到达检测、导航模式和任务队列不能受影响。
  - 如果刷新被 guard 阻止或请求失败，保留最后一条成功路线，不要清空地图或让 App
  崩溃。

  五、Standard 模式尽量保持现有体验

  - 单个目的地继续不调用 Matrix。
  - 防止 Start Route 和 Re-optimize 重复点击。
  - Standard 路线可以刷新，但必须经过 Directions/Elevation guard、缓存和去重。
  - 达到上限后保留最后路线并显示费用保护提示。


  六、队列保护

  - 开发测试模式默认最多允许 5 个路线站点。
  - 超过时提示这是费用保护限制。
  - 生产环境上限应可配置，不能硬编码破坏未来业务。
  - 不改变现有数据库中的 contributor 数量或查询逻辑。

  七、验证

  必须运行：
  - npm.cmd run typecheck
  - npm.cmd run lint
  - git diff --check

  增加纯离线测试，至少验证：
  - Matrix elements 计算正确。
  - cache hit 不增加计数。
  - 相同 in-flight 请求只调用一次底层 fetch。
  - 达到上限时在请求前阻止。
  - Green driving refresh 只包含 activeJob，不包含整个 activeQueue。
  - kill switch 关闭时不会调用 fetch。
  - 单目的地不调用 Matrix。
  - 所有测试必须 mock fetch，禁止真实网络请求。

  如果项目没有测试框架，不要为了本任务安装大型依赖；可以提取纯函数并使用现有工具
  做轻量离线测试。

  八、交付说明

  完成后请报告：
  1. 修改了哪些文件。
  2. 每项费用保护如何工作。
  3. Driver 可见行为有什么变化。
  4. Standard/Green 算法逻辑是否保持不变。
  5. 单次 1、5、10 个站点预计产生多少 Matrix elements。
  6. TypeScript、ESLint、diff check 和离线测试结果。
  7. 仍需我在 Google Cloud Console 手动完成哪些 Key/Quota 限制。

  不要启动 App，也不要通过“实际调用一次 API”来验证。
import { QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { Refine } from '@refinedev/core';
import { ConfigProvider, App as AntApp } from 'antd';
import zhCN from 'antd/locale/zh_CN';
import { useState } from 'react';
import { dataProvider, queryClient } from './shared/dataProvider';
import { authProvider, AuthProvider } from './shared/auth';
import { LoginPage, SessionExpiredPage, NotFoundPage } from './modules/auth';
import { AdminLayout } from './shared/layouts';
import { RequirePermission } from './shared/auth';
import { adminTheme } from './shared/theme/adminTheme';
import { ADMIN_NAV_COMPOSED, ADMIN_NAV_PAGES_COMPOSED } from './shared/config/adminConfig';
import { SetupPage } from './modules/setup';
import { AdminListPage, AdminDetailPage } from './modules/admin';
import { RoleListPage, RoleDetailPage } from './modules/role';
import { NotifyLogsHubPage } from './modules/notify';
import {
  SettingsLayout,
  OverviewSettingsPage,
  BaseSettingsPage,
  WechatSettingsPage,
  KfSettingsPage,
  AiSettingsPage,
  BusinessSettingsPage,
  DataResetPage,
} from './modules/settings';
import { CouponsHubPage } from './modules/coupon';
import { ExternalOrderListPage } from './modules/external-order';
import { SessionChatPage, KfAccountListPage, KfWorkbenchHubPage } from './modules/kf';
import {
  CustomerListPage,
  CustomerTagsHubPage,
  CustomerMemoriesHubPage,
  PointsHubPage,
} from './modules/customer';
import { CampaignListPage } from './modules/campaign';
import { MarketingAutomationHubPage } from './modules/marketing';
import { LandingStatsPage } from './modules/landing-stats';
import { AgentTriggersHubPage } from './modules/agent-trigger';
import { DashboardPage } from './modules/dashboard';
import { InsightBoardPage } from './modules/insight';
import { OpsBoardHubPage } from './modules/opsboard';
import { ProductsHubPage, OrderListPage, OrderDetailPage } from './modules/product';
import { ArticlesHubPage } from './modules/article';
import { StoreListPage } from './modules/store';
import { PosPage } from './modules/pos';
import { EmployeeListPage } from './modules/employee';
import { GrowthMaterialsHubPage } from './modules/growth/pages/GrowthMaterialsHubPage';
import { CopilotTasksHubPage } from './modules/copilot';
import { KnowledgeListPage } from './modules/knowledge';
import { ContentStudioHubPage } from './modules/content';
import {
  StyleBatchListPage,
  StyleBatchCreatePage,
  StyleBatchDetailPage,
} from './modules/style-training';
import { AgentProfilePageWithTools } from './modules/agent-profile';
import { AgentChatPage } from './modules/agent-chat';
import { useMessageInitializer } from './shared/hooks/useMessageInitializer';

// ============================================
// 路由表：路径 → 页面元素
//
// 菜单结构、可见权限由 shared ADMIN_NAV 定义（单一来源）；
// 本文件只声明「路由路径 → 渲染哪个组件」，路径必须与 ADMIN_NAV 的 key 对齐（启动期由
// admin-routes.spec.ts 与 API 的 AdminNavConsistencyService 双向校验）。
// 注：`/settings` 由下方显式嵌套路由块挂载，不重复放入 PAGE_ELEMENTS。
// ============================================
const PAGE_ELEMENTS: Record<string, React.ReactElement> = {
  '/dashboard': <DashboardPage />,
  '/setup': <SetupPage />,
  '/insight': <InsightBoardPage />,
  '/opsboard': <OpsBoardHubPage />,
  '/agent-chat': <AgentChatPage />,
  '/customers': <CustomerListPage />,
  '/customer-tags': <CustomerTagsHubPage />,
  '/customer-memories': <CustomerMemoriesHubPage />,
  '/points': <PointsHubPage />,
  '/products': <ProductsHubPage />,
  '/orders': <OrderListPage />,
  '/stores': <StoreListPage />,
  '/external-orders': <ExternalOrderListPage />,
  '/pos': <PosPage />,
  '/coupon-templates': <CouponsHubPage />,
  '/marketing-strategies': <MarketingAutomationHubPage />,
  '/campaigns': <CampaignListPage />,
  '/articles': <ArticlesHubPage />,
  '/content-tasks': <ContentStudioHubPage />,
  '/live-codes': <GrowthMaterialsHubPage />,
  '/kf/sessions': <KfWorkbenchHubPage />,
  '/employees': <EmployeeListPage />,
  '/copilot-tasks': <CopilotTasksHubPage />,
  '/kf/accounts': <KfAccountListPage />,
  '/kf/style': <StyleBatchListPage />,
  '/agent-profiles': <AgentProfilePageWithTools />,
  '/knowledge': <KnowledgeListPage />,
  '/agent-triggers': <AgentTriggersHubPage />,
  '/notify/records': <NotifyLogsHubPage />,
  '/admins': <AdminListPage />,
  '/roles': <RoleListPage />,
};

/** IA 收口合并/更名的全部旧路由重定向（保留历史书签与业务深链兼容） */
const LEGACY_REDIRECTS: ReadonlyArray<{ from: string; to: string }> = [
  // 经营分析
  { from: 'copilot', to: '/opsboard?tab=copilot' },
  { from: 'copilot-analytics', to: '/opsboard?tab=copilot' },
  { from: 'llm-usage', to: '/opsboard?tab=usage' },
  // 客户与会员
  { from: 'segments', to: '/customer-tags?tab=segments' },
  { from: 'kf/memories', to: '/customer-memories?tab=memories' },
  { from: 'preference-questions', to: '/customer-memories?tab=preferences' },
  { from: 'levels', to: '/points?tab=levels' },
  { from: 'gifts', to: '/points?tab=gifts' },
  // 营销与内容
  { from: 'coupon-records', to: '/coupon-templates?tab=records' },
  { from: 'marketing-runs', to: '/marketing-strategies?tab=runs' },
  { from: 'article-comments', to: '/articles?tab=comments' },
  { from: 'moment-drafts', to: '/content-tasks?tab=moments' },
  { from: 'content-assets', to: '/content-tasks?tab=assets' },
  { from: 'style-templates', to: '/content-tasks?tab=templates' },
  { from: 'welcome-settings', to: '/live-codes?tab=welcome' },
  { from: 'qr-material', to: '/live-codes?tab=material' },
  // 客服与销售
  { from: 'kf/queue', to: '/kf/sessions?tab=queue' },
  { from: 'copilot-task-rules', to: '/copilot-tasks?tab=rules' },
  { from: 'service-scenarios', to: '/copilot-tasks?tab=rules&view=scenarios' },
  // AI 与自动化
  { from: 'agent-tools', to: '/agent-profiles?tab=tools' },
  { from: 'agent-runs', to: '/agent-triggers?tab=runs' },
  // 系统设置
  { from: 'system', to: '/settings/overview' },
  { from: 'llm-configs', to: '/settings/ai' },
  { from: 'wecom/events', to: '/notify/records?tab=events' },
  { from: 'wecom/messages', to: '/notify/records?tab=messages' },
  { from: 'kf/settings', to: '/settings/kf' },
  { from: 'wecom', to: '/settings/wechat' },
];

/** 路径 → ADMIN_NAV 页面定义（用于路由守卫的权限判定） */
const NAV_PAGE = Object.fromEntries(ADMIN_NAV_PAGES_COMPOSED.map((p) => [p.key, p]));

/** ADMIN_NAV 驱动的路由（顺序即菜单顺序） */
const ADMIN_ROUTES = ADMIN_NAV_PAGES_COMPOSED.filter((page) => PAGE_ELEMENTS[page.key]).map(
  (page) => ({
    path: page.key,
    page,
    element: PAGE_ELEMENTS[page.key],
  }),
);

function App() {
  const [isReady] = useState(true);

  if (!isReady) {
    return null;
  }

  return (
    <BrowserRouter>
      <QueryClientProvider client={queryClient}>
        <ConfigProvider locale={zhCN} theme={adminTheme}>
          <AntApp>
            <AppContent />
          </AntApp>
        </ConfigProvider>
      </QueryClientProvider>
    </BrowserRouter>
  );
}

function AppContent() {
  const { message: messageApi } = AntApp.useApp();

  useMessageInitializer();

  return (
    <AuthProvider>
      <Refine
        dataProvider={dataProvider}
        authProvider={authProvider}
        notificationProvider={{
          open: (params) => {
            if (params.type === 'success') {
              messageApi.success(params.message);
            } else if (params.type === 'error') {
              messageApi.error(params.message);
            }
          },
          close: () => {},
        }}
        options={{
          reactQuery: {
            clientConfig: queryClient,
          },
        }}
        resources={[
          { name: 'admin', list: '/admins' },
          { name: 'role', list: '/roles' },
          { name: 'notify', list: '/notify/records' },
          { name: 'wecom.message', list: '/notify/records?tab=messages' },
          { name: 'wecom.event', list: '/notify/records?tab=events' },
          { name: 'customer', list: '/customers' },
          { name: 'segment', list: '/customer-tags?tab=segments' },
          { name: 'campaign', list: '/campaigns' },
          { name: 'marketing.strategy', list: '/marketing-strategies' },
          { name: 'marketing.run', list: '/marketing-strategies?tab=runs' },
          { name: 'wechatKf.contactMemory', list: '/customer-memories' },
          { name: 'wechatKf.session', list: '/kf/sessions' },
          { name: 'product', list: '/products' },
          { name: 'productCategory', list: '/products' },
          { name: 'order', list: '/orders' },
          { name: 'externalOrder', list: '/external-orders' },
          { name: 'store', list: '/stores' },
          { name: 'article', list: '/articles' },
          { name: 'points.gift', list: '/points?tab=gifts' },
          { name: 'points.level', list: '/points?tab=levels' },
          { name: 'employee', list: '/employees' },
          { name: 'liveCode', list: '/live-codes' },
          { name: 'acquisitionLink', list: '/live-codes?tab=acquisition' },
          { name: 'moment', list: '/content-tasks?tab=moments' },
          { name: 'contactTag', list: '/customer-tags' },
          { name: 'tagDef', list: '/customer-tags' },
          { name: 'copilotTask', list: '/copilot-tasks' },
          { name: 'copilotTaskRule', list: '/copilot-tasks?tab=rules' },
          { name: 'serviceScenario', list: '/copilot-tasks?tab=rules&view=scenarios' },
          { name: 'settings', list: '/settings' },
          { name: 'system', list: '/settings/overview' },
          { name: 'agentProfile', list: '/agent-profiles' },
          { name: 'agentTrigger', list: '/agent-triggers' },
          { name: 'agentRun', list: '/agent-triggers?tab=runs' },
          { name: 'llmConfig', list: '/settings/ai' },
          { name: 'contentAsset', list: '/content-tasks?tab=assets' },
          { name: 'contentTask', list: '/content-tasks' },
          { name: 'contentStyleTemplate', list: '/content-tasks?tab=templates' },
        ]}
      >
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/unauthorized" element={<SessionExpiredPage />} />
          <Route path="/" element={<AdminLayout nav={ADMIN_NAV_COMPOSED} />}>
            <Route index element={<Navigate to="/dashboard" replace />} />
            {ADMIN_ROUTES.map(({ path, page, element }) => (
              <Route
                key={path}
                path={path.replace(/^\//, '')}
                element={<RequirePermission page={page}>{element}</RequirePermission>}
              />
            ))}

            {/* —— 以下为 ADMIN_NAV 之外的子页面：详情/创建页与其所属列表页同权 —— */}
            <Route
              path="kf/sessions/:id"
              element={
                <RequirePermission page={NAV_PAGE['/kf/sessions']}>
                  <SessionChatPage />
                </RequirePermission>
              }
            />
            <Route
              path="kf/style/new"
              element={
                <RequirePermission page={NAV_PAGE['/kf/style']}>
                  <StyleBatchCreatePage />
                </RequirePermission>
              }
            />
            <Route
              path="kf/style/:id"
              element={
                <RequirePermission page={NAV_PAGE['/kf/style']}>
                  <StyleBatchDetailPage />
                </RequirePermission>
              }
            />
            <Route
              path="orders/:id"
              element={
                <RequirePermission page={NAV_PAGE['/orders']}>
                  <OrderDetailPage />
                </RequirePermission>
              }
            />
            <Route
              path="admins/:id"
              element={
                <RequirePermission page={NAV_PAGE['/admins']}>
                  <AdminDetailPage />
                </RequirePermission>
              }
            />
            <Route
              path="roles/:id"
              element={
                <RequirePermission page={NAV_PAGE['/roles']}>
                  <RoleDetailPage />
                </RequirePermission>
              }
            />

            {/* 非菜单路由：如故官网落地页统计（非通用商家经营菜单项，保留 URL 供内部排查） */}
            <Route
              path="landing-stats"
              element={
                <RequirePermission page={{ permission: 'landingstats:read' }}>
                  <LandingStatsPage />
                </RequirePermission>
              }
            />

            {/* 历史书签与旧路由重定向 */}
            {LEGACY_REDIRECTS.map(({ from, to }) => (
              <Route key={from} path={from} element={<Navigate to={to} replace />} />
            ))}

            {/* 平台参数子页：配置总览与系统体检 + 五域 Tab（SettingsLayout 内 Tabs 驱动） */}
            <Route
              path="settings"
              element={
                <RequirePermission page={NAV_PAGE['/settings']}>
                  <SettingsLayout />
                </RequirePermission>
              }
            >
              <Route index element={<Navigate to="/settings/overview" replace />} />
              <Route path="overview" element={<OverviewSettingsPage />} />
              <Route path="base" element={<BaseSettingsPage />} />
              <Route path="wechat" element={<WechatSettingsPage />} />
              <Route path="kf" element={<KfSettingsPage />} />
              <Route path="ai" element={<AiSettingsPage />} />
              <Route path="rules" element={<BusinessSettingsPage />} />
              <Route path="reset-data" element={<DataResetPage />} />
              <Route path="system" element={<Navigate to="/settings/overview" replace />} />
              <Route path="business" element={<Navigate to="/settings/rules" replace />} />
              <Route path="*" element={<Navigate to="/settings/overview" replace />} />
            </Route>
          </Route>
          <Route path="/404" element={<NotFoundPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </Refine>
    </AuthProvider>
  );
}

export default App;

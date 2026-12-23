import type { ReactNode } from 'react';
import { Result, Button } from 'antd';
import { useNavigate } from 'react-router-dom';
import { canAccessNavPage, type AdminNavLeaf } from '@wesale/shared';
import { useAuth } from '../auth/AuthContext';

/**
 * 路由级权限守卫。
 *
 * 与菜单共用同一条权限判定链（shared `canAccessNavPage`）：
 *   - 菜单可见的页面进来一定有权限；
 *   - 被模块开关隐藏的页面直链访问仍按用户权限鉴权；
 *   - 直接输 URL 进无权限页面时给 403 提示，避免页面发请求后白屏。
 *
 * 注意：这只是 UX 层。**真正的权限边界在后端 permissionProcedure**，
 * 前端守卫被绕过（如修改 JWT）也不会泄露数据。
 */
export const RequirePermission = ({
  page,
  children,
}: {
  page: Pick<AdminNavLeaf, 'permission' | 'anyPermissions'>;
  children: ReactNode;
}) => {
  const { user } = useAuth();
  const navigate = useNavigate();

  if (canAccessNavPage(page, user)) return <>{children}</>;

  return (
    <Result
      status="403"
      title="没有访问权限"
      subTitle="当前账号的角色未包含此页面的权限。如需开通，请联系管理员在「系统设置 → 角色权限」中配置。"
      extra={
        <Button type="primary" onClick={() => navigate('/dashboard')}>
          返回工作台
        </Button>
      }
    />
  );
};

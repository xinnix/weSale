-- 规则行初始化（DEF 全集 = shared COPILOT_TASK_RULE_DEFS，行来源随迁移走：
-- 生产只跑 migrate deploy 不跑 seed）。
-- 四参数（delay_minutes/title_template/assign_to）落 NULL = 回落代码默认；
-- 存量配置并入见文件尾 UPDATE。

INSERT INTO "copilot_task_rules"
  ("id", "event_type", "name", "enabled", "delay_minutes", "title_template", "assign_to",
   "action", "task_type", "close_task_types", "close_match_key", "source_type", "source_key",
   "subject_key", "description", "created_at", "updated_at")
VALUES
  ('rule_repurchase_shipped', 'trade.order_shipped', '复购跟进 → 发货 35 天后', true, NULL, NULL, NULL,
   'CREATE', 'REPURCHASE', NULL, NULL, 'ORDER', 'orderId', 'orderId',
   '存量规则迁移：原 createRepurchaseForOrder 硬编码（默认 35 天，平台参数/服务场景可配）。', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('rule_close_on_cancelled', 'trade.order_cancelled', '订单取消 → 关闭复购任务', true, NULL, NULL, NULL,
   'CLOSE', NULL, '["REPURCHASE"]', 'orderId', NULL, NULL, NULL,
   '按 subjectRef（orderId）关闭该订单未完成的复购任务。', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('rule_close_on_refunded', 'trade.order_refunded', '订单退款 → 关闭复购任务', true, NULL, NULL, NULL,
   'CLOSE', NULL, '["REPURCHASE"]', 'orderId', NULL, NULL, NULL,
   '同事件第二条规则另建退款安抚任务（逐条执行）。', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('rule_aftersale_refunded', 'trade.order_refunded', '退款安抚 → 立即跟进', true, NULL, NULL, NULL,
   'CREATE', 'AFTERSALE_FOLLOW_UP', NULL, NULL, 'EVENT', 'orderId', 'orderId',
   '与关单规则同事件逐条执行：先关复购任务，再建安抚任务。', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('rule_welcome_registered', 'identity.user_registered', '新客首访 → 注册 1 天后', true, NULL, NULL, NULL,
   'CREATE', 'WELCOME_FOLLOW_UP', NULL, NULL, 'EVENT', 'userId', 'userId',
   '延迟 1 天；无归属销售时任务无主（侧边栏全员可见兜底）。', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);

-- ── 存量配置并入（行为不回退）：复购规则的延迟/启停 ← 旧配置链 ──
-- 旧链优先级（copilot-task.service.getOffsetDays）：场景行停用→关；场景行 offsetDays 非 null→它；
-- 否则平台参数 TASK_REPURCHASE_OFFSET_DAYS；都无→默认 35（此处行值为 NULL 即代码默认 35）。

-- 1) 服务场景行停用 → 规则停用
UPDATE "copilot_task_rules" r SET "enabled" = false
  FROM "service_scenarios" s
  WHERE r."event_type" = 'trade.order_shipped' AND r."task_type" = 'REPURCHASE'
    AND s."key" = 'TASK_REPURCHASE' AND s."enabled" = false;

-- 2) 服务场景行 offsetDays 显式（含 0）→ delay 覆盖；0 = 旧语义「不排期」→ 停用
UPDATE "copilot_task_rules" r
  SET "delay_minutes" = s."offset_days" * 1440,
      "enabled" = CASE WHEN s."offset_days" = 0 THEN false ELSE r."enabled" END
  FROM "service_scenarios" s
  WHERE r."event_type" = 'trade.order_shipped' AND r."task_type" = 'REPURCHASE'
    AND s."key" = 'TASK_REPURCHASE' AND s."offset_days" IS NOT NULL;

-- 3) 场景行未配 offset（NULL = 出厂 35）时，平台参数显式值并入；0 = 旧语义关闭 → 停用
UPDATE "copilot_task_rules" r
  SET "delay_minutes" = (ss."value"::int) * 1440,
      "enabled" = CASE WHEN (ss."value"::int) = 0 THEN false ELSE r."enabled" END
  FROM "system_settings" ss
  WHERE r."event_type" = 'trade.order_shipped' AND r."task_type" = 'REPURCHASE'
    AND ss."key" = 'TASK_REPURCHASE_OFFSET_DAYS' AND ss."value" ~ '^[0-9]+$'
    AND NOT EXISTS (
      SELECT 1 FROM "service_scenarios" s
      WHERE s."key" = 'TASK_REPURCHASE' AND s."offset_days" IS NOT NULL
    );

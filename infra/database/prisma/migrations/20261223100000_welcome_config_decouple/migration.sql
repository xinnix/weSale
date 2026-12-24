-- 加好友欢迎语配置单一入口（脱离营销策略）
-- 顺序：1 回填 welcomeCard → 2 停用原欢迎用策略 → 3 删列。
-- 注：wesale 无 MarketingStrategy.isWelcomeDefault（无全局默认福利策略列），故无该列回填/删除步骤。

-- 1. 活码回填：绑定了策略且该策略有券模板的活码，把券模板 id 收进 welcomeCard.couponTemplateId
--    （welcome_card 为 NULL / JSON null → 写 COUPON 卡；已是 COUPON 且缺 couponTemplateId → 合并补上；
--     其余显式卡型 NONE/PRODUCT 不动）
UPDATE "live_codes" lc
SET "welcome_card" = CASE
  WHEN lc."welcome_card" IS NULL OR lc."welcome_card" = 'null'::jsonb
    THEN jsonb_build_object('kind', 'COUPON', 'couponTemplateId', ms."coupon_template_id")
  ELSE lc."welcome_card" || jsonb_build_object('couponTemplateId', ms."coupon_template_id")
END
FROM "marketing_strategies" ms
WHERE lc."welcome_strategy_id" = ms."id"
  AND ms."coupon_template_id" IS NOT NULL
  AND (
    lc."welcome_card" IS NULL
    OR lc."welcome_card" = 'null'::jsonb
    OR (
      lc."welcome_card"->>'kind' = 'COUPON'
      AND NULLIF(lc."welcome_card"->>'couponTemplateId', '') IS NULL
    )
  );

-- 2. 停用原欢迎用策略（被活码绑定的策略；不删历史 run）
UPDATE "marketing_strategies"
SET "status" = 'DISABLED',
    "updated_at" = now()
WHERE "id" IN (
  SELECT DISTINCT "welcome_strategy_id"
  FROM "live_codes"
  WHERE "welcome_strategy_id" IS NOT NULL
);

-- 3. 删除废弃列（PG 自动带走依赖的 FK / 索引）
ALTER TABLE "live_codes" DROP COLUMN "welcome_strategy_id";

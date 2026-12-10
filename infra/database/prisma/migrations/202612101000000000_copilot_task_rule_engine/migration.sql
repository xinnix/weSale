-- 反哺 item 25（2026-12）：跟进任务规则登记表引擎 + subjectRef 关单键
-- DDL 段由 prisma migrate diff 生成；规则行数据段在下一迁移
-- 202612101100000000_copilot_task_rule_seed_rows（新枚举值不可与其 INSERT 同事务：
-- PG「unsafe use of new value」）。

-- AlterEnum
ALTER TYPE "CopilotTaskSourceType" ADD VALUE 'EVENT';

-- AlterEnum
ALTER TYPE "CopilotTaskType" ADD VALUE 'AFTERSALE_FOLLOW_UP';

-- AlterEnum
ALTER TYPE "CopilotTaskType" ADD VALUE 'WELCOME_FOLLOW_UP';

-- AlterTable：关单键（规则引擎 CREATE 写入业务对象 id，CLOSE 按 subjectRef 关任务）
ALTER TABLE "copilot_tasks" ADD COLUMN "subject_ref" TEXT;

-- CreateTable：规则登记表（四参数可空 = 回落代码默认；逻辑字段代码权威）
CREATE TABLE "copilot_task_rules" (
    "id" TEXT NOT NULL,
    "event_type" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "delay_minutes" INTEGER,
    "title_template" TEXT,
    "assign_to" TEXT,
    "action" TEXT NOT NULL DEFAULT 'CREATE',
    "task_type" "CopilotTaskType",
    "close_task_types" JSONB,
    "close_match_key" TEXT,
    "source_type" TEXT,
    "source_key" TEXT,
    "subject_key" TEXT,
    "description" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "copilot_task_rules_pkey" PRIMARY KEY ("id")
);

-- CreateIndex：同事件多规则（CREATE 行按 (eventType, taskType) 区分）
CREATE UNIQUE INDEX "copilot_task_rules_event_type_task_type_key" ON "copilot_task_rules"("event_type", "task_type");

-- CLOSE 规则行 taskType 为 NULL，复合唯一对 NULL 不去重（NULL != NULL），
-- partial 唯一索引保同事件至多一条 CLOSE 规则行
CREATE UNIQUE INDEX "copilot_task_rules_event_type_close_key" ON "copilot_task_rules"("event_type")
  WHERE "task_type" IS NULL;

-- CreateIndex：CLOSE 规则按关单键收敛未完成任务
CREATE INDEX "copilot_tasks_subject_ref_status_idx" ON "copilot_tasks"("subject_ref", "status");

-- 存量 ORDER 任务回灌关单键（subjectRef = sourceId）：迁移上线即具备关单能力
UPDATE "copilot_tasks" SET "subject_ref" = "source_id"
  WHERE "source_type" = 'ORDER' AND "source_id" IS NOT NULL AND "subject_ref" IS NULL;

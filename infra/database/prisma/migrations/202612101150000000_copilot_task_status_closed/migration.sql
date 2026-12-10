-- 规则自动关单状态（订单取消/退款等事实关闭，区别于人工 DONE/DISMISSED）
ALTER TYPE "CopilotTaskStatus" ADD VALUE 'CLOSED';

import { Card, Col, Row, Spin, Empty, Segmented, Typography, Table } from 'antd';
import { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { getTrpcClient } from '../../../shared/trpc/trpcClient';
import { useQuery } from '@tanstack/react-query';
import type { LooseValue } from '../../../types/api';

const { Title, Text } = Typography;

type RangeDay = 7 | 14 | 30;

/** 与 API LandingTrackService.getAbTest 的单组返回对齐（AppRouter 类型在 admin 侧为 unknown） */
type AbVariantStats = {
  homeVisitors: number;
  videoPlays: number;
  clicks: number;
  calcClicks: number;
  benefitsVisitors: number;
  solutionsClicks: number;
  solutionsVisitors: number;
  experienceClicks: number;
};

export function LandingStatsPage() {
  const [days, setDays] = useState<RangeDay>(7);
  // AppRouter 类型在 monorepo 中暂为 unknown（已知问题），这里通过 any 转发到 tRPC proxy
  const trpc = getTrpcClient() as LooseValue;

  const overview = useQuery({
    queryKey: ['landingStats', 'overview', days],
    queryFn: () => trpc.landingStats.overview.query({ days }),
    refetchInterval: 60_000,
  });

  const timeSeries = useQuery({
    queryKey: ['landingStats', 'timeSeries', days],
    queryFn: () => trpc.landingStats.timeSeries.query({ days }),
    refetchInterval: 60_000,
  });

  const topPaths = useQuery({
    queryKey: ['landingStats', 'topPaths', days],
    queryFn: () => trpc.landingStats.topPaths.query({ days }),
    refetchInterval: 60_000,
  });

  const topSources = useQuery({
    queryKey: ['landingStats', 'topSources', days],
    queryFn: () => trpc.landingStats.topSources.query({ days }),
    refetchInterval: 60_000,
  });

  const abTest = useQuery({
    queryKey: ['landingStats', 'abTest', days],
    queryFn: () => trpc.landingStats.abTest.query({ days }),
    refetchInterval: 60_000,
  });

  const isLoading =
    overview.isLoading ||
    timeSeries.isLoading ||
    topPaths.isLoading ||
    topSources.isLoading ||
    abTest.isLoading;

  const chartData = useMemo(
    () => (timeSeries.data || []).map((d) => ({ date: d.date.slice(5), PV: d.pv, UV: d.uv })),
    [timeSeries.data],
  );

  const abRows = useMemo(() => {
    const data = abTest.data as { a?: AbVariantStats; b?: AbVariantStats } | undefined;
    const rate = (num: number, den: number) =>
      den > 0 ? `${((num / den) * 100).toFixed(1)}%` : '-';
    return (['a', 'b'] as const).map((variant) => {
      const s = data?.[variant];
      const home = s?.homeVisitors ?? 0;
      return {
        variant,
        label: variant === 'a' ? 'A · 原首页' : 'B · 老板的一天',
        homeVisitors: home,
        videoPlays: s?.videoPlays ?? 0,
        calcClicks: s?.calcClicks ?? 0,
        benefitsVisitors: s?.benefitsVisitors ?? 0,
        benefitsRate: rate(s?.benefitsVisitors ?? 0, home),
        experienceClicks: s?.experienceClicks ?? 0,
        solutionsVisitors: s?.solutionsVisitors ?? 0,
      };
    });
  }, [abTest.data]);

  return (
    <div style={{ padding: 24 }}>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: 16,
        }}
      >
        <Title level={4} style={{ margin: 0 }}>
          落地页访问统计
        </Title>
        <Segmented
          options={[
            { label: '7 天', value: 7 },
            { label: '14 天', value: 14 },
            { label: '30 天', value: 30 },
          ]}
          value={days}
          onChange={(v) => setDays(v as RangeDay)}
        />
      </div>

      <Spin spinning={isLoading}>
        <Row gutter={16}>
          <Col span={6}>
            <Card>
              <Text type="secondary">页面浏览 (PV)</Text>
              <div style={{ fontSize: 28, fontWeight: 600, marginTop: 8 }}>
                {overview.data?.pv ?? '-'}
              </div>
            </Card>
          </Col>
          <Col span={6}>
            <Card>
              <Text type="secondary">独立访客 (UV)</Text>
              <div style={{ fontSize: 28, fontWeight: 600, marginTop: 8 }}>
                {overview.data?.uv ?? '-'}
              </div>
            </Card>
          </Col>
          <Col span={6}>
            <Card>
              <Text type="secondary">进入次数</Text>
              <div style={{ fontSize: 28, fontWeight: 600, marginTop: 8 }}>
                {overview.data?.entryCount ?? '-'}
              </div>
              <Text type="secondary" style={{ fontSize: 12 }}>
                无 referrer 的访问
              </Text>
            </Card>
          </Col>
          <Col span={6}>
            <Card>
              <Text type="secondary">人均浏览</Text>
              <div style={{ fontSize: 28, fontWeight: 600, marginTop: 8 }}>
                {overview.data && overview.data.uv > 0
                  ? (overview.data.pv / overview.data.uv).toFixed(2)
                  : '-'}
              </div>
              <Text type="secondary" style={{ fontSize: 12 }}>
                PV / UV
              </Text>
            </Card>
          </Col>
        </Row>

        <Card title="访问趋势" style={{ marginTop: 16 }}>
          {chartData.length === 0 ? (
            <Empty description="暂无数据" />
          ) : (
            <ResponsiveContainer width="100%" height={280}>
              <AreaChart data={chartData} margin={{ top: 10, right: 16, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="pvGradient" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#1677ff" stopOpacity={0.4} />
                    <stop offset="95%" stopColor="#1677ff" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="uvGradient" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#52c41a" stopOpacity={0.4} />
                    <stop offset="95%" stopColor="#52c41a" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                <XAxis dataKey="date" tick={{ fontSize: 12 }} />
                <YAxis tick={{ fontSize: 12 }} allowDecimals={false} />
                <Tooltip />
                <Area
                  type="monotone"
                  dataKey="PV"
                  stroke="#1677ff"
                  fill="url(#pvGradient)"
                  strokeWidth={2}
                />
                <Area
                  type="monotone"
                  dataKey="UV"
                  stroke="#52c41a"
                  fill="url(#uvGradient)"
                  strokeWidth={2}
                />
              </AreaChart>
            </ResponsiveContainer>
          )}
        </Card>

        <Row gutter={16} style={{ marginTop: 16 }}>
          <Col span={12}>
            <Card title="访问页面 Top 5">
              <Table
                size="small"
                dataSource={topPaths.data || []}
                rowKey="path"
                pagination={false}
                columns={[
                  { title: '路径', dataIndex: 'path' },
                  { title: '访问次数', dataIndex: 'count', width: 100, align: 'right' },
                ]}
                locale={{ emptyText: <Empty description="暂无数据" /> }}
              />
            </Card>
          </Col>
          <Col span={12}>
            <Card title="访问来源 Top 5">
              <Table
                size="small"
                dataSource={topSources.data || []}
                rowKey="source"
                pagination={false}
                columns={[
                  { title: '来源', dataIndex: 'source' },
                  { title: 'PV', dataIndex: 'pv', width: 80, align: 'right' },
                  { title: 'UV', dataIndex: 'uv', width: 80, align: 'right' },
                ]}
                locale={{ emptyText: <Empty description="暂无数据" /> }}
              />
            </Card>
          </Col>
        </Row>

        <Card title="首页 A/B 实验（按分组）" style={{ marginTop: 16 }}>
          <Table
            size="small"
            dataSource={abRows}
            rowKey="variant"
            pagination={false}
            columns={[
              { title: '分组', dataIndex: 'label' },
              { title: '首页访客', dataIndex: 'homeVisitors', width: 100, align: 'right' },
              { title: '视频播放', dataIndex: 'videoPlays', width: 90, align: 'right' },
              { title: '点击算账', dataIndex: 'calcClicks', width: 90, align: 'right' },
              { title: '到达算账页', dataIndex: 'benefitsVisitors', width: 110, align: 'right' },
              { title: '算账页到达率', dataIndex: 'benefitsRate', width: 120, align: 'right' },
              { title: '进入体验区', dataIndex: 'experienceClicks', width: 110, align: 'right' },
              { title: '进入行业方案', dataIndex: 'solutionsVisitors', width: 120, align: 'right' },
            ]}
            locale={{ emptyText: <Empty description="暂无分组数据" /> }}
          />
          <Text type="secondary" style={{ fontSize: 12, display: 'block', marginTop: 12 }}>
            访客首次打开首页时按 cookie 五五分组，30 天内保持同一版；爬虫固定看 A 组、不计入。到达率
            = 打开过算账页的访客 ÷
            首页访客。样本小的时候差异没有统计意义——每组至少几百访客再下结论。
          </Text>
        </Card>
      </Spin>
    </div>
  );
}

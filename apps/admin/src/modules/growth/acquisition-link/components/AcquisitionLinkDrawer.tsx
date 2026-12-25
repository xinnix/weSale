import { useCallback, useEffect, useState } from 'react';
import { Alert, App as AntApp, Button, Drawer, Form, Select, Space, Typography } from 'antd';
import { StandardForm } from '../../../../shared/components/StandardForm';
import type { FieldDefinition } from '../../../../shared/components/StandardForm';
import { getTrpcClient } from '../../../../shared/trpc/trpcClient';
import type { LooseValue } from '../../../../types/api';

export interface AcquisitionLinkFormRecord {
  id: string;
  linkName: string;
  campaignName?: string | null;
  rangeUserids?: string[];
  rangeDeptIds?: number[];
  skipVerify?: boolean;
  markSource?: boolean;
  priorityType?: number | null;
  priorityUserids?: string[] | null;
}

interface FormOptions {
  employees: Array<{ id: string; name: string; wecomUserid: string }>;
}

interface AcquisitionLinkDrawerProps {
  open: boolean;
  record: AcquisitionLinkFormRecord | null;
  onClose: () => void;
  onSaved: () => void;
}

/**
 * 接待成员选择（wesale 无企微部门模型，仅按成员；上限 500 人）。
 * 自定义字段自带 Form.Item，由 StandardForm.custom 直接渲染。
 */
function RangeField({
  form,
  options,
  loading,
}: {
  form: ReturnType<typeof Form.useForm>[0];
  options: FormOptions;
  loading: boolean;
}) {
  const rangeUserids = Form.useWatch('rangeUserids', form) as string[] | undefined;
  const coverage = (rangeUserids ?? []).length;

  return (
    <Space direction="vertical" style={{ width: '100%' }} size={8}>
      <Form.Item
        name="rangeUserids"
        label="接待成员（在职且有企微 userid）"
        rules={[{ required: true, message: '请至少选择 1 名成员' }]}
        style={{ marginBottom: 0 }}
      >
        <Select
          mode="multiple"
          showSearch
          optionFilterProp="label"
          placeholder="搜索并选择成员"
          maxTagCount="responsive"
          loading={loading}
          options={options.employees.map((e) => ({
            value: e.wecomUserid,
            label: `${e.name}（${e.wecomUserid}）`,
          }))}
        />
      </Form.Item>
      <Alert
        type={coverage > 500 ? 'error' : coverage === 0 ? 'info' : 'success'}
        showIcon
        message={`已选成员 ${coverage} 人（上限 500 人）`}
      />
    </Space>
  );
}

/**
 * 新建 / 编辑获客链接 Drawer（反哺自 meiliclub #127，wesale 适配：去掉部门模式）：
 * 链接名（≤30 字符）、活动备注、接待成员、skip_verify、
 * priority_option（仅部分经营类目支持，失败按企微报错提示）、mark_source。
 */
export function AcquisitionLinkDrawer({
  open,
  record,
  onClose,
  onSaved,
}: AcquisitionLinkDrawerProps) {
  const { message } = AntApp.useApp();
  const [form] = Form.useForm();
  const [options, setOptions] = useState<FormOptions>({ employees: [] });
  const [optionsLoading, setOptionsLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const isEdit = Boolean(record);
  const priorityType = Form.useWatch('priorityType', form);

  const loadOptions = useCallback(async () => {
    setOptionsLoading(true);
    try {
      const res = (await (getTrpcClient() as LooseValue).acquisitionLink.formOptions.query(
        {},
      )) as FormOptions;
      setOptions({ employees: res?.employees ?? [] });
    } catch (err) {
      message.error(err instanceof Error ? err.message : '加载成员选项失败');
    } finally {
      setOptionsLoading(false);
    }
  }, [message]);

  useEffect(() => {
    if (!open) return;
    void loadOptions();
    form.resetFields();
    if (record) {
      form.setFieldsValue({
        linkName: record.linkName,
        campaignName: record.campaignName ?? '',
        rangeUserids: record.rangeUserids ?? [],
        skipVerify: record.skipVerify ?? true,
        markSource: record.markSource ?? true,
        priorityType: String(record.priorityType ?? 0),
        priorityUserids: record.priorityUserids ?? [],
      });
    } else {
      form.setFieldsValue({
        rangeUserids: [],
        skipVerify: true,
        markSource: true,
        priorityType: '0',
        priorityUserids: [],
      });
    }
  }, [open, record, form, loadOptions]);

  const handleSubmit = async () => {
    try {
      const values = await form.validateFields();
      const rangeUserids: string[] = values.rangeUserids ?? [];
      if (rangeUserids.length === 0) {
        message.error('请至少选择 1 名成员');
        return;
      }
      const priorityType = values.priorityType ? Number(values.priorityType) : null;
      setSubmitting(true);
      const client = getTrpcClient() as LooseValue;
      // 不传 rangeDeptIds：后端 updateLink 保留既有部门值（同步来的范围不被静默清空）
      const payload = {
        linkName: values.linkName,
        campaignName: values.campaignName || undefined,
        rangeUserids,
        skipVerify: values.skipVerify,
        markSource: values.markSource,
        priorityType: priorityType as 1 | 2 | null,
        priorityUserids: Number(priorityType) === 2 ? (values.priorityUserids ?? []) : undefined,
      };
      if (record) {
        await client.acquisitionLink.update.mutate({ id: record.id, ...payload });
        message.success('获客链接已更新');
      } else {
        await client.acquisitionLink.create.mutate(payload);
        message.success('获客链接已创建');
      }
      onSaved();
      onClose();
    } catch (err) {
      if ((err as { errorFields?: unknown })?.errorFields) return;
      message.error(err instanceof Error ? err.message : '保存失败');
    } finally {
      setSubmitting(false);
    }
  };

  const fields: FieldDefinition[] = [
    {
      key: 'linkName',
      label: '链接名',
      type: 'input',
      required: true,
      placeholder: '如：双十二小红书投放',
      maxLength: 30,
      tooltip: '企微 link_name 限制 ≤30 个字符（超长企微会拒绝或截断，以企微返回为准）',
      rules: [
        {
          validator: (_, v) =>
            Array.from(String(v ?? '')).length <= 30
              ? Promise.resolve()
              : Promise.reject(new Error('链接名不能超过 30 个字符')),
        },
      ],
    },
    {
      key: 'campaignName',
      label: '活动名 / 备注',
      type: 'input',
      placeholder: '本地活动名，用于按活动检索（可空，默认同链接名）',
      maxLength: 100,
    },
    {
      key: 'range',
      label: '接待范围',
      type: 'custom',
      render: (_, f) => <RangeField form={f} options={options} loading={optionsLoading} />,
    },
    {
      key: 'skipVerify',
      label: '免验证添加',
      type: 'switch',
      tooltip: 'skip_verify：客户点链接后免好友验证直接添加（企微默认开启）',
    },
    {
      key: 'markSource',
      label: '标记来源',
      type: 'switch',
      tooltip: 'mark_source：企微侧是否给客户打来源标记（默认开启）',
    },
    {
      key: 'priorityType',
      label: '优先分配（priority_option）',
      type: 'select',
      tooltip: '仅部分经营类目支持；企业不支持时企微会返回 errcode，按报错提示处理即可',
      options: [
        { label: '关闭（不设置）', value: '0' },
        { label: 'type=1 优先添加指定成员', value: '1' },
        { label: 'type=2 按比例分配指定成员', value: '2' },
      ],
    },
    {
      key: 'priorityUserids',
      label: '优先成员 userid（type=2 必填）',
      type: 'custom',
      render: () =>
        Number(priorityType) === 2 ? (
          <Form.Item
            name="priorityUserids"
            label="优先成员（priority_userid_list）"
            rules={[
              {
                validator: (_, v) =>
                  Array.isArray(v) && v.length > 0
                    ? Promise.resolve()
                    : Promise.reject(new Error('type=2 时请至少选择 1 名优先成员')),
              },
            ]}
            tooltip="按比例分配给指定成员，最多 1000 人"
          >
            <Select
              mode="multiple"
              showSearch
              optionFilterProp="label"
              maxTagCount="responsive"
              loading={optionsLoading}
              placeholder="搜索并选择优先成员"
              options={options.employees.map((e) => ({
                value: e.wecomUserid,
                label: `${e.name}（${e.wecomUserid}）`,
              }))}
            />
          </Form.Item>
        ) : null,
    },
  ];

  return (
    <Drawer
      title={isEdit ? '编辑获客链接' : '新建获客链接'}
      placement="right"
      open={open}
      onClose={onClose}
      width={640}
      destroyOnClose
      footer={
        <div style={{ textAlign: 'right' }}>
          <Space>
            <Button onClick={onClose}>取消</Button>
            <Button type="primary" loading={submitting} onClick={handleSubmit}>
              保存
            </Button>
          </Space>
        </div>
      }
    >
      <Typography.Paragraph type="secondary">
        一条获客链接对应一个活动/渠道；客户点链接打开成员名片加好友时，归因短码会自动写入客户
        utmSource。
      </Typography.Paragraph>
      <StandardForm form={form} isEdit={isEdit} fields={fields} />
    </Drawer>
  );
}

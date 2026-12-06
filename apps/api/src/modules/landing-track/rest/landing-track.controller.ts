import { Body, Controller, Headers, Ip, Post } from '@nestjs/common';
import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';
import { Public } from '../../auth/decorators/decorators';
import {
  LandingTrackService,
  LANDING_TRACK_EVENTS,
  type LandingTrackEvent,
} from '../services/landing-track.service';

/**
 * 入参是白名单校验（全局 forbidNonWhitelisted）：这里没声明的字段会被直接拒收。
 * 新增字段只在 landing 新版会带，旧版 landing 不带也照样通过——两边可以分开上线。
 */
class LandingTrackDto {
  @IsString()
  @MaxLength(255)
  path!: string;

  @IsOptional()
  @IsString()
  @MaxLength(512)
  referrer?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(128)
  utmSource?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(128)
  utmMedium?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(128)
  utmCampaign?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  sessionId?: string | null;

  /** 事件类型，缺省 page_view（访问）。cta_click / video_play 只进统一事件流，不落访问表 */
  @IsOptional()
  @IsIn(LANDING_TRACK_EVENTS)
  event?: LandingTrackEvent;

  /** 点击目标（路径 / 锚点 / 主机名 / 按钮文字）或视频文件名 */
  @IsOptional()
  @IsString()
  @MaxLength(255)
  target?: string | null;

  /** 首页 A/B 分组（landing 中间件写入的分组 cookie） */
  @IsOptional()
  @IsIn(['a', 'b'])
  variant?: 'a' | 'b' | null;
}

@Controller('landing')
export class LandingTrackController {
  constructor(private readonly trackService: LandingTrackService) {}

  @Public()
  @Post('track')
  async track(
    @Body() body: LandingTrackDto,
    @Ip() ip: string,
    @Headers('user-agent') userAgent?: string,
  ) {
    await this.trackService.track({
      ...body,
      userAgent: userAgent || null,
      ip: ip || null,
    });
    return { ok: true };
  }
}

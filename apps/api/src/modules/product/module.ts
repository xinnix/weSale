import { Module } from '@nestjs/common';
import { ServiceDeskModule } from '../service-desk/module';
import { ProductService } from './services/product.service';
import { InventoryService } from './services/inventory.service';
import { OrderService } from './services/order.service';
import { RecommendationService } from './services/recommendation.service';
import { ProductController } from './rest/product.controller';
import { PointsModule } from '../points/module';
import { WechatModule } from '../wechat/wechat.module';
import { CustomerProfileModule } from '../customer-profile/customer-profile.module';

@Module({
  imports: [
    ServiceDeskModule,
    PointsModule, // OrderService 支付发分钩子依赖 PointsService
    WechatModule, // OrderService 发货上报微信依赖 WechatService
    CustomerProfileModule, // OrderService 支付钩子触发客户画像更新
  ],
  controllers: [ProductController],
  providers: [ProductService, OrderService, RecommendationService, InventoryService],
  exports: [ProductService, OrderService, InventoryService],
})
export class ProductModule {}

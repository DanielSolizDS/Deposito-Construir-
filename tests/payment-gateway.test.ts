import {test} from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import {createPaymentCharge,verifyMercadoPagoWebhook,onlinePaymentAvailable} from '../server/services/paymentGateway.ts';

const input={orderNumber:'DC-TEST',amountCents:1000,method:'pix' as const,customerName:'Cliente Teste',customerEmail:'teste@example.com',customerDocument:'00000000000'};
test('produção sem configuração bloqueia cobrança fictícia',async()=>{
 const before={...process.env};
 try{process.env.NODE_ENV='production';delete process.env.MERCADOPAGO_ACCESS_TOKEN;assert.equal(onlinePaymentAvailable(),false);await assert.rejects(createPaymentCharge(input),/indisponível/);}
 finally{for(const key of Object.keys(process.env))if(!(key in before))delete process.env[key];Object.assign(process.env,before);}
});
test('assinatura Mercado Pago valida manifesto e rejeita adulteração',()=>{
 const previous=process.env.PAYMENT_WEBHOOK_SECRET;
 try{process.env.PAYMENT_WEBHOOK_SECRET='secret-test';const signature='ts=123,v1='+crypto.createHmac('sha256','secret-test').update('id:123;request-id:abc;ts:123;').digest('hex');assert.equal(verifyMercadoPagoWebhook(signature,'abc','123'),true);assert.equal(verifyMercadoPagoWebhook(signature,'abc','124'),false);assert.equal(verifyMercadoPagoWebhook('ts=123,v1=bad','abc','123'),false);}
 finally{if(previous===undefined)delete process.env.PAYMENT_WEBHOOK_SECRET;else process.env.PAYMENT_WEBHOOK_SECRET=previous;}
});

import { describe, it, expect, afterEach, vi } from 'vitest';
import nock from 'nock';
import { TradingApiClient } from '@/api/client-trading.js';
import type { EbayApiClient } from '@/api/client.js';

function makeClient(): TradingApiClient {
  const rest = {
    getConfig: vi.fn().mockReturnValue({ environment: 'production' }),
    getOAuthClient: vi.fn().mockReturnValue({ getAccessToken: vi.fn().mockResolvedValue('t') }),
  } as unknown as EbayApiClient;
  return new TradingApiClient(rest);
}

describe('AddFixedPriceItem serialization', () => {
  afterEach(() => {
    nock.cleanAll();
    nock.enableNetConnect();
  });

  it('emits the tag names eBay expects for pictures, shipping, best offer and returns', async () => {
    nock.disableNetConnect();
    let body = '';
    nock('https://api.ebay.com')
      .post('/ws/api.dll', (b: string) => {
        body = b;
        return true;
      })
      .reply(
        200,
        '<?xml version="1.0"?><AddFixedPriceItemResponse xmlns="urn:ebay:apis:eBLBaseComponents"><Ack>Success</Ack><ItemID>123</ItemID></AddFixedPriceItemResponse>'
      );

    await makeClient().execute('AddFixedPriceItem', {
      Item: {
        Title: 'T',
        PrimaryCategory: { CategoryID: '4193' },
        StartPrice: { value: '59.99', currencyID: 'USD' },
        PicturesDetails: { PictureURL: ['https://i.ebayimg.com/a.jpg'] },
        BestOfferDetails: { BestOfferEnabled: true },
        ListingDetails: { MinimumBestOfferPrice: { value: '40.00', currencyID: 'USD' } },
        ShippingDetails: {
          ShippingServiceOptions: {
            ShippingServiceID: 'USPSParcel',
            ShippingServicePriority: '1',
            ShippingType: 'Calculated',
            ShippingServiceCost: '0',
          },
        },
        ShippingPackageDetails: { PackageLength: 11, WeightMajor: 1, WeightMinor: 8 },
        ReturnPolicy: {
          ReturnsAcceptedOption: 'ReturnsNotAccepted',
          ReturnsWithinOption: 'Days_30',
          Description: 'No returns',
        },
      },
    });

    expect(body).toContain('<PictureDetails>');
    expect(body).not.toContain('PicturesDetails');
    expect(body).toContain('<ShippingService>USPSParcel</ShippingService>');
    expect(body).not.toContain('ShippingServiceID');
    expect(body).toMatch(/<ShippingDetails>[\s\S]*<ShippingType>Calculated<\/ShippingType>/);
    expect(body).not.toMatch(/<ShippingServiceOptions>[\s\S]*<ShippingType>/);
    expect(body).not.toContain('<ShippingServiceCost');
    expect(body).toContain('<MinimumBestOfferPrice currencyID="USD">40.00</MinimumBestOfferPrice>');
    expect(body).toContain('<BestOfferEnabled>true</BestOfferEnabled>');
    expect(body).toContain('<PackageLength unit="in">11</PackageLength>');
    expect(body).toContain('<WeightMinor unit="oz">8</WeightMinor>');
    expect(body).not.toContain('ReturnsWithinOption');
    expect(body).toContain('<Country>US</Country>');
  });

  it('is safe to transform an item twice (prices are not double-encoded)', () => {
    const c = makeClient();
    const once = c.transformItemForXML({ StartPrice: { value: '59.99', currencyID: 'USD' } });
    const twice = c.transformItemForXML(once);
    expect(twice.StartPrice).toEqual({ '#text': '59.99', '@_currencyID': 'USD' });
  });
});

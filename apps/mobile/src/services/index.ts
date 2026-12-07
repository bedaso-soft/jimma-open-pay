import { mockHomeService } from './mock/home-service';
import { mockProvidersService } from './mock/providers-service';
import { mockReceiveService } from './mock/receive-service';
import { mockTestTools } from './mock/test-tools';
import type { AppServices } from './types';

/**
 * The one place that decides where data comes from.
 * When the backend is ready, import the API implementations here instead
 * (for example from ./api) and no screen has to change.
 */
export const services: AppServices = {
  home: mockHomeService,
  providers: mockProvidersService,
  receive: mockReceiveService,
  testTools: mockTestTools,
};

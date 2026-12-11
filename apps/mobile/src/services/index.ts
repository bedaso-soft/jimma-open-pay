import { mockActivityService } from './mock/activity-service';
import { mockAuthService } from './mock/auth-service';
import { mockCollectionsService } from './mock/collections-service';
import { mockHomeService } from './mock/home-service';
import { mockPayService } from './mock/pay-service';
import { mockProvidersService } from './mock/providers-service';
import { mockReceiveService } from './mock/receive-service';
import { mockSessionService } from './mock/session-service';
import { mockTeamService } from './mock/team-service';
import { mockTestTools } from './mock/test-tools';
import type { AppServices } from './types';

/**
 * The one place that decides where data comes from.
 * When the backend is ready, import the API implementations here instead
 * (for example from ./api) and no screen has to change.
 */
export const services: AppServices = {
  auth: mockAuthService,
  session: mockSessionService,
  team: mockTeamService,
  home: mockHomeService,
  activity: mockActivityService,
  providers: mockProvidersService,
  receive: mockReceiveService,
  collections: mockCollectionsService,
  pay: mockPayService,
  testTools: mockTestTools,
};

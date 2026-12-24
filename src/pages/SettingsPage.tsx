import ShopifyStandardsSettings from '@/components/settings/ShopifyStandardsSettings';
import PlaceholderPage from '@/components/PlaceholderPage';
import UserManagement from '@/components/UserManagement';
import CycleCourierIntegration from '@/components/settings/CycleCourierIntegration';
import TypeformIntegration from '@/components/settings/TypeformIntegration';
import ShopifyIntegration from '@/components/settings/ShopifyIntegration';
import SquarespaceIntegration from '@/components/settings/SquarespaceIntegration';
import EbayIntegration from '@/components/settings/EbayIntegration';
import QuickBooksIntegration from '@/components/settings/QuickBooksIntegration';
import XeroIntegration from '@/components/settings/XeroIntegration';
import ListingFormats from '@/components/settings/ListingFormats';
import StorageBays from '@/components/settings/StorageBays';
import InspectABikeIntegration from '@/components/settings/InspectABikeIntegration';
import EmailNotifications from '@/components/settings/EmailNotifications';
import BikeReferenceSettings from '@/components/settings/BikeReferenceSettings';
import DeliverySettings from '@/components/settings/DeliverySettings';
import ShopAddressSettings from '@/components/settings/ShopAddressSettings';
import VatSettings from '@/components/settings/VatSettings';
import InvoiceBrandingSettings from '@/components/settings/InvoiceBrandingSettings';
import ListingChannelSettings from '@/components/settings/ListingChannelSettings';
import ShopifyTemplateSettings from '@/components/settings/ShopifyTemplateSettings';
import DeferralSettings from '@/components/settings/DeferralSettings';
import DataPrivacySettings from '@/components/settings/DataPrivacySettings';

import { useAuth } from '@/hooks/useAuth';
import { Settings } from 'lucide-react';
import BookTimeSettings from '@/components/settings/BookTimeSettings';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { PageHeader } from '@/components/velo/PageShell';

export default function SettingsPage() {
  const { profile, hasRole } = useAuth();
  const isAdmin = hasRole('admin', 'owner');

  if (!isAdmin) {
    const features = [
      'User profile management',
      'Password change functionality', 
      'Notification preferences',
      'Display settings',
      'Account security options',
      'System preferences',
      'Integration settings'
    ];

    return (
      <PlaceholderPage
        title="Settings"
        description="System configuration and preferences"
        icon={Settings}
        features={features}
      />
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Settings"
        description="People, system rules, integrations and listing formats."
      />

      <Tabs
        defaultValue={(() => {
          const requested = new URLSearchParams(window.location.search).get('tab') ?? 'users';
          const allowed = ['users', 'system', 'integrations', 'listings', 'bays', 'privacy'];
          return allowed.includes(requested) ? requested : 'users';
        })()}
        className="w-full md:flex md:items-start md:gap-6"
      >
        <TabsList className="mb-4 flex h-auto w-full flex-wrap justify-start gap-1 bg-transparent p-0 md:mb-0 md:w-56 md:shrink-0 md:flex-col md:items-stretch md:border md:border-border md:bg-card md:p-1">
          <TabsTrigger className="justify-start data-[state=active]:bg-secondary" value="users">User Management</TabsTrigger>
          <TabsTrigger className="justify-start data-[state=active]:bg-secondary" value="system">System</TabsTrigger>
          <TabsTrigger className="justify-start data-[state=active]:bg-secondary" value="integrations">Integrations</TabsTrigger>
          <TabsTrigger className="justify-start data-[state=active]:bg-secondary" value="listings">Listing Formats</TabsTrigger>
          <TabsTrigger className="justify-start data-[state=active]:bg-secondary" value="bays">Storage Bays</TabsTrigger>
          <TabsTrigger className="justify-start data-[state=active]:bg-secondary" value="privacy">Data &amp; privacy</TabsTrigger>
        </TabsList>


        <TabsContent className="min-w-0 flex-1 space-y-4" value="users">
          <UserManagement />
        </TabsContent>

        <TabsContent className="min-w-0 flex-1 space-y-4" value="system">
          <ShopAddressSettings />
          <BikeReferenceSettings />
          <DeliverySettings />
          <VatSettings />
          <BookTimeSettings />
          <InvoiceBrandingSettings />
          <EmailNotifications />
        </TabsContent>

        <TabsContent className="min-w-0 flex-1 space-y-4" value="integrations">
          <div className="grid grid-cols-1 gap-4">
            <CycleCourierIntegration />
            <TypeformIntegration />
            <ShopifyIntegration />
            <SquarespaceIntegration />
            <EbayIntegration />
            <QuickBooksIntegration />
            <XeroIntegration />
            <InspectABikeIntegration />
          </div>
        </TabsContent>

        <TabsContent className="min-w-0 flex-1 space-y-4" value="listings">
          <ListingChannelSettings />
          <ShopifyStandardsSettings />
          <ShopifyTemplateSettings />
          <DeferralSettings />
          <ListingFormats />
        </TabsContent>

        <TabsContent className="min-w-0 flex-1 space-y-4" value="bays">
          <StorageBays />
        </TabsContent>

        <TabsContent className="min-w-0 flex-1 space-y-4" value="privacy">
          <DataPrivacySettings />
        </TabsContent>
      </Tabs>
    </div>
  );
}
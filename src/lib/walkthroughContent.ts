// Wording and highlight targets for the walkthrough. Text follows the
// "Getting started with VeloDealer" guide and the app's own button names.
import type { StageId } from './walkthroughRules';

export interface TourSpot {
  /** Page the dealer needs to be on. */
  route: string;
  /** data-tour names, most specific first; the first one on screen is highlighted. */
  targets: string[];
  title: string;
  body: string;
}

export const DEMO_SAMPLE = {
  search: 'Trek Domane SL 6 2022',
  frameNumber: 'DEMO12345678',
  accessories: 'Pedals, bottle cage, front light',
  purchasePrice: 1200,
  askingPrice: 1800,
  customerName: 'Demo customer',
  fault: { title: 'Worn chain', component: 'Drivetrain', description: 'Chain stretched past 0.75%. Replace before sale.', parts_cost: 25, labour_cost: 15 },
  partExchange: {
    make: 'Specialized', model: 'Allez Sport', year: '2021', frame_number: 'DEMO87654321',
    size: '54', colour: 'Red', bike_type: 'road', value: '500',
  },
};

export function stageSpots(stage: StageId, ids: { demo?: string | null; partExchange?: string | null; demoStatus?: string | null }): TourSpot[] {
  const bike = ids.demo ? `/bikes/${ids.demo}` : '/bikes';
  // The label and bay are normally done on the Cleaning page; once the bike has moved on, its own page is used.
  const inCleaning = !ids.demoStatus || ids.demoStatus === 'cleaning';
  switch (stage) {
    case 'address':
      return [{ route: '/onboarding', targets: ['shop-address', 'reference-prefix'], title: 'Shop address and reference prefix',
        body: 'Enter your shop address, then choose a short prefix for your bike references. Pick one you will keep, because it is printed on every label.' }];
    case 'vat':
      return [{ route: '/onboarding', targets: ['vat-choice'], title: 'Are you VAT registered?',
        body: 'Choose Yes or No. If you are not registered, VAT disappears from every screen.' }];
    case 'bays':
      return [{ route: '/onboarding', targets: ['generate-a1-a10', 'generate-bays'], title: 'Create your storage bays',
        body: 'Create the places bikes are kept. Press Generate A1 to A10 to make a run in one go, or add your own.' }];
    case 'add_bike':
      return [{ route: '/bikes', targets: ['create-bike', 'bike-lookup', 'add-bike'], title: 'Add the demo bike',
        body: `Press Add Bike. Under Fill in bike details, search “${DEMO_SAMPLE.search}”, pick the match so the spec fills in, then press Create Bike.` }];
    case 'intake':
      return [{ route: '/intake', targets: ['complete-intake', 'use-sample-intake', 'process-intake'], title: 'Complete its intake',
        body: 'Press Process intake on the demo bike. Use sample details fills in the frame number, accessories and photos for you. Then press Complete Intake.' }];
    case 'label':
      if (!inCleaning) return [{ route: bike, targets: ['bike-label'], title: 'Print its label',
        body: 'Open the demo bike and press Label (4x6 PDF) to get its label with a QR code.' }];
      return [{ route: '/cleaning', targets: ['print-labels', 'label-tick'], title: 'Print its label',
        body: 'The bike is now on the Cleaning page. Tick it, then press Labels to get a 4x6 label with a QR code.' }];
    case 'bay':
      if (!inCleaning) return [{ route: '/bikes', targets: ['assign-bay'], title: 'Assign it to a bay',
        body: 'Open Bikes and find the demo bike. Type the bay and number, for example A and 1, then press Assign.' }];
      return [{ route: '/cleaning', targets: ['assign-bay'], title: 'Assign it to a bay',
        body: 'Type the bay and number, for example A and 1, then press Assign.' }];
    case 'cleaning':
      return [{ route: '/cleaning', targets: ['came-clean', 'view-clean'], title: 'Clean it',
        body: 'Press View & Clean and tick the checklist; saving the full list finishes the job. If no cleaning was needed, press This bike came clean.' }];
    case 'add_issue':
      return [{ route: bike, targets: ['save-issue', 'use-sample-issue', 'add-issue'], title: 'Record a sample fault',
        body: 'On the bike’s page, scroll to Inspection and press Add issue. Use sample issue fills in a worn chain with parts and labour costs.' }];
    case 'complete_inspection':
      return [{ route: bike, targets: ['complete-inspection'], title: 'Complete the inspection',
        body: 'Issues found is ticked for you. Press Complete inspection to send the fault for approval.' }];
    case 'approve':
      return [{ route: '/repairs', targets: ['approve-fault'], title: 'Approve the repair',
        body: 'Repairs is where you decide each fault. Press Approve on the demo bike’s fault; it becomes a job in Jobs.' }];
    case 'repair':
      return [{ route: '/jobs', targets: ['job-done', 'job-start'], title: 'Do the repair',
        body: 'Each approved fault becomes a job. Press Start, then Done. The bike then moves on to Photos.' }];
    case 'photos':
      return [{ route: ids.demo ? `/bikes/${ids.demo}/photos` : '/photos', targets: ['continue-to-listing', 'use-sample-photos'], title: 'Take its photos',
        body: 'Follow the on-screen outlines; the first three shots are required. Use sample photos adds them for you. Then press Continue to listing.' }];
    case 'listing':
      return [{ route: bike, targets: ['copy-listing'], title: 'Check its listing',
        body: 'Read the title, condition and description as a buyer would. Press Preview listing to see it the way a buyer would.' }];
    case 'sale':
      return [{ route: bike, targets: ['record-sale-submit', 'record-sale-open'], title: 'Practise a sale',
        body: 'Press Record sale. The demo customer is swapping a second bike, with a £500 allowance under Part exchange. Check the Part exchange allowance line comes off the amount due, then press Record sale.' }];
    case 'part_exchange_tour':
      return [
        { route: '/intake', targets: ['part-exchange-row'], title: 'The part exchange arrives in Intake',
          body: 'The customer’s bike is now in your stock at Intake. Take it through the workshop like any other bike.' },
        { route: ids.partExchange ? `/bikes/${ids.partExchange}` : '/intake', targets: ['part-exchange-badge'], title: 'Taken in part exchange',
          body: 'Its page is marked Taken in part exchange, and the £500 allowance is its purchase cost.' },
      ];
    case 'submissions_tour':
      return [
        { route: '/submissions', targets: ['submissions-list'], title: 'Where enquiries arrive',
          body: 'Enquiries from your connected forms land in Submissions. Each is marked Sale or Part exchange, so you can see whether the customer wants cash or a swap.' },
        { route: '/submissions', targets: ['submission-create-bike', 'submissions-list'], title: 'Create bike',
          body: 'Use Create bike when you are buying the bike outright. It becomes a bike in your stock, ready for intake.' },
        { route: '/submissions', targets: ['submission-part-ex', 'submissions-list'], title: 'Part ex',
          body: 'Use Part ex when the bike is going towards one of yours. You choose the bike they are buying and the allowance.' },
        { route: '/submissions', targets: ['submission-reject', 'submissions-list'], title: 'Reject',
          body: 'If you say no, give a reason when you press Reject; it stays on the enquiry.' },
      ];
    case 'wrap_up':
      return [{ route: '/help', targets: ['learn-more'], title: 'All eight steps done',
        body: 'Your shop is set up and you have taken a bike from intake to a sale. Next, pick anything from the Learn more list.' }];
  }
}

export interface OptionalStep { id: string; title: string; summary: string; spot: TourSpot }

export const OPTIONAL_STEPS: OptionalStep[] = [
  { id: 'channels', title: 'Connect eBay, Shopify or Squarespace', summary: 'List bikes on your own accounts and end the listing when a bike sells elsewhere.',
    spot: { route: '/settings?tab=integrations', targets: ['settings-integrations'], title: 'Connect a sales channel', body: 'Everything is in Settings → Integrations. Connect eBay, Shopify or Squarespace before your first listing.' } },
  { id: 'templates', title: 'Set up listing templates', summary: 'Give every listing the same look and wording.',
    spot: { route: '/settings?tab=listings', targets: ['settings-listings'], title: 'Listing templates', body: 'In Settings → Listing Formats, pick the site, set the Title format and write the Template body. Each site has its own tab.' } },
  { id: 'accounts', title: 'Connect QuickBooks or Xero', summary: 'Post purchases, sales invoices and margin-scheme VAT.',
    spot: { route: '/settings?tab=integrations', targets: ['settings-integrations'], title: 'Connect your accounts software', body: 'Connect accounts software with care: once connected, a bike’s purchase price posts to your stock account at intake. Choose the right accounts with your bookkeeper first.' } },
  { id: 'stock_list', title: 'Email your stock list to info@velodealer.com', summary: 'Send your spreadsheet as it is, so we can make sure it imports in your format.',
    spot: { route: '/bikes', targets: ['import-excel'], title: 'Import your existing stock', body: 'Email your spreadsheet to info@velodealer.com first, in .xlsx or .csv. When we confirm it is ready, press Import from Excel here.' } },
  { id: 'team', title: 'Add your team and set book times', summary: 'Give each person only the role they need, and set the standard minutes for each task.',
    spot: { route: '/settings?tab=users', targets: ['settings-users'], title: 'Add your team', body: 'Go to Settings → User Management → Add User. Mechanics and detailers never see money figures. Book times are under Settings → System.' } },
  { id: 'break_bike', title: 'Break a bike into parts', summary: 'When the parts are worth more than the whole, turn a bike into stock parts.',
    spot: { route: '/bikes', targets: ['bike-list'], title: 'Break a bike', body: 'Open a bike with a filled-in spec and press Break bike. Tick Keep beside each part you want and type its value.' } },
  { id: 'consignor_investor', title: 'Add a consignor or investor', summary: 'Sell bikes for other people, or let investors fund your stock.',
    spot: { route: '/owners', targets: ['new-consignor'], title: 'Consignors and investors', body: 'Open Consignors → New consignor to sell someone’s bike for them. Investors are added under Investors → Add investor.' } },
  { id: 'quote', title: 'Build a quote', summary: 'Price a custom build and see your profit before you commit.',
    spot: { route: '/quote-builder', targets: ['new-quote'], title: 'Quote Builder', body: 'Press New quote, name it and choose the VAT scheme. Add each part with its cost, then enter the sale price.' } },
  { id: 'courier', title: 'Book a collection or delivery', summary: 'Book transport with Cycle Courier Co without leaving the bike.',
    spot: { route: '/logistics', targets: ['logistics-page'], title: 'Collections and deliveries', body: 'Connect Cycle Courier Co in Settings → Integrations. Then open a bike and press Book delivery under Logistics.' } },
];

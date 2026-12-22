// Swahili UI strings, keyed by the English text (same convention as the API's lang/sw.json).
const sw: Record<string, string> = {
  // Tabs
  Shop: 'Duka', Orders: 'Maagizo', Cart: 'Kikapu', Profile: 'Wasifu', Dashboard: 'Dashibodi', Manage: 'Simamia',
  Order: 'Agizo', Report: 'Ripoti', Reports: 'Ripoti', POS: 'POS', Inventory: 'Stoo', Attendance: 'Mahudhurio',
  Expenses: 'Matumizi', Home: 'Nyumbani', Jobs: 'Kazi',
  // Screen titles
  About: 'Kuhusu', 'Change Password': 'Badilisha Nenosiri', Checkout: 'Malipo', 'Contact Support': 'Wasiliana na Msaada',
  'Delete Account': 'Futa Akaunti', Deliveries: 'Usafirishaji', 'Delivery Detail': 'Maelezo ya Usafirishaji', Devices: 'Vifaa',
  'Du4Me requests': 'Maombi ya Du4Me', 'Edit Profile': 'Hariri Wasifu', FAQ: 'Maswali', 'Help Center': 'Kituo cha Msaada',
  Incident: 'Tukio', 'My Reports': 'Ripoti Zangu', 'Order Detail': 'Maelezo ya Agizo', 'Privacy Policy': 'Sera ya Faragha',
  'Product Detail': 'Maelezo ya Bidhaa', 'Report Incident': 'Ripoti Tukio', Settings: 'Mipangilio', 'Shop Detail': 'Maelezo ya Duka',
  Shops: 'Maduka', 'Terms & Conditions': 'Vigezo na Masharti', 'Transport services': 'Huduma za Usafiri', Wishlist: 'Orodha ya Matamanio',
  // Menus
  'About M-TAI': 'Kuhusu M-TAI', 'Push Notifications': 'Arifa', Language: 'Lugha',
  CRM: 'CRM', 'Customers and relationships': 'Wateja na mahusiano', 'Employees and attendance': 'Wafanyakazi na mahudhurio',
  Finance: 'Fedha', HR: 'Rasilimali Watu', 'Locations and suppliers': 'Maeneo na wasambazaji', 'Low Stock': 'Stoo Chache',
  'Manage all your orders': 'Simamia maagizo yako yote', Manufacturing: 'Uzalishaji', 'Personal Shop': 'Duka Binafsi',
  'Prepare an order for a customer': 'Andaa agizo kwa mteja', Products: 'Bidhaa', 'Products and stock levels': 'Bidhaa na viwango vya stoo',
  Revenue: 'Mapato', 'Revenue and payouts': 'Mapato na malipo', 'Sales and performance analytics': 'Uchambuzi wa mauzo na utendaji',
  'Share My Shop': 'Shiriki Duka Langu', 'Shop Code': 'Namba ya Duka', 'Copy or share your public shop link': 'Nakili au shiriki kiungo cha duka lako',
  'Shop for yourself as an individual': 'Nunua kwa ajili yako binafsi', Warehouse: 'Ghala', 'Where you are signed in': 'Ulipoingia',
  'Production and recipes': 'Uzalishaji na mapishi', 'Approve orders a supplier prepares for you': 'Idhinisha maagizo anayokuandalia msambazaji',
  'Accident, breakdown, theft or other': 'Ajali, hitilafu, wizi au mengineyo', 'Active and completed deliveries': 'Safari zinazoendelea na zilizokamilika',
  'Buy for yourself': 'Nunua kwa ajili yako', 'Deliveries map': 'Ramani ya safari', 'Delivery options and the inspection rule': 'Njia za usafirishaji na kanuni ya ukaguzi',
  'Incident reports and their status': 'Ripoti za matukio na hali zake', 'Log out': 'Toka', 'My Jobs': 'Kazi Zangu',
  'Pickup points around you': 'Sehemu za kuchukua mzigo karibu nawe', 'Report an incident': 'Ripoti tukio', 'Vehicle & profile': 'Gari na wasifu',
  Department: 'Idara', Email: 'Barua pepe', 'Employee No': 'Namba ya Mfanyakazi', Phone: 'Simu', Position: 'Cheo',
  Account: 'Akaunti', Support: 'Msaada', 'Privacy & Security': 'Faragha na Usalama',
  Wallet: 'Pochi', 'What you have earned': 'Ulichopata',
  // Login
  'Marketplace at your fingertips': 'Soko mkononi mwako', 'Welcome back': 'Karibu tena', 'Sign in to continue': 'Ingia ili kuendelea',
  'Email or phone': 'Barua pepe au simu', Password: 'Nenosiri', 'Enter your password': 'Weka nenosiri lako',
  'Forgot Password?': 'Umesahau Nenosiri?', 'Remember device': 'Kumbuka kifaa', 'Shared or borrowed device': 'Kifaa cha pamoja au cha kuazima',
  "Nothing is saved on this device, and you're signed out after 10 minutes of inactivity.":
    'Hakuna kinachohifadhiwa kwenye kifaa hiki, na utatolewa baada ya dakika 10 bila shughuli.',
  'Sign In': 'Ingia', "Don't have an account?": 'Huna akaunti?', 'Create an account': 'Fungua akaunti', 'Login Failed': 'Imeshindwa Kuingia',
  'Continue with Google': 'Endelea na Google', or: 'au',
  'Sign in to continue shopping and tracking your orders': 'Ingia ili uendelee kununua na kufuatilia maagizo yako',
  'Email or Phone': 'Barua pepe au Simu',
  'Guest Device: nothing is saved on this device and you are signed out after 10 minutes of inactivity.':
    'Kifaa cha Mgeni: hakuna kinachohifadhiwa kwenye kifaa hiki na utatolewa baada ya dakika 10 bila shughuli.',
  'New to M-TAI?': 'Mgeni kwenye M-TAI?', 'Try Again': 'Jaribu Tena',
  // Devices / Du4Me
  'Where your account is signed in': 'Akaunti yako imeingia wapi', 'Sign out all other devices': 'Toka kwenye vifaa vingine vyote',
  'Sign out': 'Toka', 'This device': 'Kifaa hiki', 'Guest device': 'Kifaa cha mgeni',
  'Shops preparing an order for you': 'Maduka yanayokuandalia agizo', Approve: 'Kubali', Decline: 'Kataa',
  'Confirm order': 'Thibitisha agizo', 'Send back': 'Rudisha', 'Please confirm your order': 'Tafadhali thibitisha agizo lako',
  Total: 'Jumla', 'If they ask, read them this code': 'Wakiomba, wasomee namba hii',
  'Only share it with someone you are talking to now.': 'Mpe tu mtu unayeongea naye sasa.', Earlier: 'Awali',
  'No requests': 'Hakuna maombi',
  // Dialog buttons
  // Onboarding & auth
  'Log In': 'Ingia', 'Create an Account': 'Fungua Akaunti', Sell: 'Uza', Deliver: 'Safirisha',
  'Shop from trusted stores near you': 'Nunua kutoka maduka unayoyaamini karibu nawe',
  'Browse real shops, order in a few taps and follow every order to your door.': 'Tazama maduka halisi, agiza kwa mguso mchache na fuatilia kila agizo hadi mlangoni.',
  'Run your shop from your phone': 'Endesha duka lako kwa simu yako',
  'Orders, stock, staff and sales in one place, so customers find you first.': 'Maagizo, stoo, wafanyakazi na mauzo sehemu moja, ili wateja wakupate kwanza.',
  'Move cargo and earn': 'Safirisha mizigo upate kipato',
  'Transporters get loads nearby, a live map and a wallet that shows every shilling earned.': 'Wasafirishaji hupata mizigo karibu, ramani hai na pochi inayoonyesha kila shilingi waliyopata.',
  Cancel: 'Ghairi', OK: 'Sawa', Confirm: 'Thibitisha', Close: 'Funga', Done: 'Imekamilika',
};

export default sw;

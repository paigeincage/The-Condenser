export type HomeBuildOptionValue = string | boolean;

export type HomeBuildTaskType =
  | 'work'
  | 'inspection'
  | 'delivery'
  | 'milestone'
  | 'quality'
  | 'customer'
  | 'record';

export interface HomeBuildPhase {
  key: string;
  name: string;
  startDay: number;
  endDay: number;
}

export interface HomeBuildOptionChoice {
  value: string;
  label: string;
}

export interface HomeBuildOption {
  key: string;
  label: string;
  description: string;
  type: 'boolean' | 'select';
  defaultValue: HomeBuildOptionValue;
  choices?: HomeBuildOptionChoice[];
}

export interface HomeBuildTaskCondition {
  optionKey: string;
  values: HomeBuildOptionValue[];
}

export interface HomeBuildTask {
  key: string;
  day: number;
  phaseKey: string;
  title: string;
  description: string;
  trade: string;
  taskType: HomeBuildTaskType;
  prerequisites: string[];
  conditions?: HomeBuildTaskCondition[];
  critical?: boolean;
  requiresEvidence?: boolean;
}

export interface HomeBuildPlaybook {
  key: string;
  version: number;
  name: string;
  description: string;
  maxDay: number;
  phases: HomeBuildPhase[];
  options: HomeBuildOption[];
  tasks: HomeBuildTask[];
}

type OptionalTaskFields = Partial<
  Pick<HomeBuildTask, 'conditions' | 'critical' | 'requiresEvidence'>
>;

function task(
  key: string,
  day: number,
  phaseKey: string,
  title: string,
  description: string,
  trade: string,
  taskType: HomeBuildTaskType,
  prerequisites: string[] = [],
  optional: OptionalTaskFields = {},
): HomeBuildTask {
  return { key, day, phaseKey, title, description, trade, taskType, prerequisites, ...optional };
}

function when(optionKey: string, ...values: HomeBuildOptionValue[]): HomeBuildTaskCondition[] {
  return [{ optionKey, values }];
}

export const HOME_BUILD_PLAYBOOK: HomeBuildPlaybook = {
  key: 'home-build-89',
  version: 1,
  name: '89-Day Home Build',
  description:
    'A neutral, configurable residential construction schedule from site setup through buyer handoff and closing.',
  maxDay: 89,
  phases: [
    { key: 'site-foundation', name: 'Site Setup & Foundation', startDay: 1, endDay: 16 },
    { key: 'framing-dry-in', name: 'Framing & Dry-In', startDay: 17, endDay: 35 },
    { key: 'rough-envelope', name: 'Rough-Ins & Exterior Envelope', startDay: 36, endDay: 43 },
    { key: 'insulation-drywall', name: 'Insulation & Drywall', startDay: 44, endDay: 50 },
    { key: 'trim-paint', name: 'Cabinets, Trim & Paint', startDay: 51, endDay: 57 },
    { key: 'surfaces-fixtures', name: 'Surfaces & Fixtures', startDay: 58, endDay: 64 },
    { key: 'commissioning-site', name: 'Commissioning & Site Completion', startDay: 65, endDay: 72 },
    { key: 'final-quality', name: 'Final Quality & Certification', startDay: 73, endDay: 82 },
    { key: 'buyer-handoff', name: 'Buyer Handoff & Closing', startDay: 83, endDay: 89 },
  ],
  options: [
    {
      key: 'exteriorFinish',
      label: 'Exterior finish',
      description: 'Primary exterior cladding system.',
      type: 'select',
      defaultValue: 'mixed',
      choices: [
        { value: 'brick', label: 'Brick' },
        { value: 'stucco', label: 'Stucco' },
        { value: 'mixed', label: 'Mixed' },
      ],
    },
    {
      key: 'energySource',
      label: 'Energy source',
      description: 'Primary appliance and heating energy source.',
      type: 'select',
      defaultValue: 'electric',
      choices: [
        { value: 'electric', label: 'Electric' },
        { value: 'gas', label: 'Gas' },
      ],
    },
    {
      key: 'stories',
      label: 'Stories',
      description: 'Number of occupied stories.',
      type: 'select',
      defaultValue: 'one',
      choices: [
        { value: 'one', label: 'One story' },
        { value: 'two', label: 'Two stories' },
      ],
    },
    { key: 'grinderPump', label: 'Grinder pump', description: 'Include a sewage grinder-pump system.', type: 'boolean', defaultValue: false },
    { key: 'hersTesting', label: 'Energy rating tests', description: 'Include rough and final home-energy rating tests.', type: 'boolean', defaultValue: false },
    { key: 'fireSprinklers', label: 'Fire sprinklers', description: 'Include a residential fire-sprinkler system.', type: 'boolean', defaultValue: false },
    { key: 'outdoorLiving', label: 'Outdoor living', description: 'Include the selected outdoor-living package.', type: 'boolean', defaultValue: false },
    {
      key: 'fireplaceFinish',
      label: 'Fireplace finish',
      description: 'Selected decorative fireplace surround.',
      type: 'select',
      defaultValue: 'none',
      choices: [
        { value: 'none', label: 'None' },
        { value: 'mantel', label: 'Mantel' },
        { value: 'brick', label: 'Brick' },
        { value: 'stone', label: 'Stone' },
        { value: 'tile', label: 'Tile' },
      ],
    },
    { key: 'windowCoverings', label: 'Window coverings', description: 'Include installed blinds or shutters.', type: 'boolean', defaultValue: false },
    { key: 'jurisdictionFoundationInspection', label: 'Foundation inspection', description: 'Jurisdiction requires its own foundation inspection.', type: 'boolean', defaultValue: true },
    { key: 'jurisdictionFrameInspection', label: 'Frame inspection', description: 'Jurisdiction requires frame and mechanical inspection.', type: 'boolean', defaultValue: true },
    { key: 'jurisdictionExteriorInspection', label: 'Exterior inspection', description: 'Jurisdiction requires exterior wall or drainage-plane inspection.', type: 'boolean', defaultValue: true },
  ],
  tasks: [
    task('temporary-power', 1, 'site-foundation', 'Set temporary power', 'Install a temporary service pole and meter base and request the utility release inspection.', 'Electrical', 'work', [], { critical: true }),
    task('site-waste-container', 1, 'site-foundation', 'Deliver site waste container', 'Place a construction waste container at the lot and confirm safe access.', 'Site Services', 'delivery'),
    task('buyer-start-meeting', 1, 'site-foundation', 'Conduct buyer start meeting', 'Confirm plans, selected options, communication expectations, and the target construction sequence with the buyer.', 'Customer Care', 'customer', [], { requiresEvidence: true }),
    task('stake-home', 1, 'site-foundation', 'Stake the home footprint', 'Set the home corners and reference points before foundation forms are placed.', 'Surveying', 'work', [], { critical: true, requiresEvidence: true }),
    task('survey-lot', 1, 'site-foundation', 'Verify lot survey pins', 'Confirm lot corners, setbacks, and control points against the approved plot plan.', 'Surveying', 'inspection', [], { critical: true, requiresEvidence: true }),
    task('scrape-building-pad', 1, 'site-foundation', 'Scrape the building pad', 'Remove excess topsoil and unsuitable material where required before form setup.', 'Grading', 'work', ['survey-lot']),
    task('set-foundation-forms', 2, 'site-foundation', 'Set foundation forms', 'Install form boards to establish the slab footprint and elevations.', 'Foundation', 'work', ['stake-home', 'scrape-building-pad'], { critical: true }),
    task('record-construction-start', 2, 'site-foundation', 'Record construction start', 'Record the exact date forms are installed as the formal field-start milestone.', 'Construction Management', 'record', ['set-foundation-forms'], { requiresEvidence: true }),
    task('place-foundation-fill', 3, 'site-foundation', 'Place foundation fill', 'Place and compact approved fill inside the forms.', 'Foundation', 'work', ['set-foundation-forms']),
    task('verify-form-layout', 4, 'site-foundation', 'Verify form layout and setbacks', 'Survey the forms against the plot plan and resolve any elevation or setback discrepancy before underground work.', 'Engineering', 'inspection', ['set-foundation-forms'], { critical: true, requiresEvidence: true }),
    task('trench-foundation', 4, 'site-foundation', 'Trench foundation beams', 'Shape beam trenches and prepare the formed pad for underground plumbing.', 'Foundation', 'work', ['place-foundation-fill', 'verify-form-layout']),
    task('underground-plumbing-start', 5, 'site-foundation', 'Start underground plumbing', 'Install below-slab drain, waste, vent, and supply components.', 'Plumbing', 'work', ['trench-foundation']),
    task('yard-water-sewer', 5, 'site-foundation', 'Connect yard water and sewer lines', 'Connect the home service lines to the approved utility points.', 'Plumbing', 'work', ['trench-foundation']),
    task('underground-plumbing-complete', 5, 'site-foundation', 'Complete underground plumbing', 'Complete the underground plumbing scope and prepare filled stacks for testing.', 'Plumbing', 'milestone', ['underground-plumbing-start'], { critical: true }),
    task('underground-plumbing-inspection', 6, 'site-foundation', 'Pass underground plumbing inspection', 'Obtain the required pressure or water test approval before covering piping or releasing payment.', 'Plumbing', 'inspection', ['underground-plumbing-complete'], { critical: true, requiresEvidence: true }),
    task('bed-underground-piping', 6, 'site-foundation', 'Bed underground piping', 'Place and compact approved bedding beneath and around piping while maintaining design slope.', 'Plumbing', 'work', ['underground-plumbing-inspection']),
    task('grade-and-poly', 7, 'site-foundation', 'Complete slab grade and vapor barrier', 'Finish beam trenches, grade the pads, and install the vapor barrier after plumbing approval.', 'Foundation', 'work', ['bed-underground-piping'], { critical: true }),
    task('order-grinder-pump', 7, 'site-foundation', 'Order grinder-pump equipment', 'Release the grinder-pump basin and alarm equipment for the selected sewage system.', 'Plumbing', 'delivery', ['yard-water-sewer'], { conditions: when('grinderPump', true) }),
    task('slab-electrical-penetrations', 8, 'site-foundation', 'Install slab electrical penetrations', 'Install island conduit, floor-box conduit, grounding electrode, and other plan-required slab penetrations.', 'Electrical', 'work', ['grade-and-poly']),
    task('case-out-foundation', 8, 'site-foundation', 'Complete foundation case-outs', 'Form garage depressions, brick ledges, block-outs, and slab edges.', 'Foundation', 'work', ['grade-and-poly']),
    task('install-post-tension-cables', 9, 'site-foundation', 'Install post-tension cables', 'Install and support post-tension cables per the engineered foundation plan.', 'Foundation', 'work', ['case-out-foundation'], { critical: true }),
    task('pre-pour-engineering-inspection', 10, 'site-foundation', 'Complete engineering pre-pour inspection', 'Verify reinforcing, cables, penetrations, forms, and slab preparation against approved plans.', 'Engineering', 'inspection', ['install-post-tension-cables', 'slab-electrical-penetrations'], { critical: true, requiresEvidence: true }),
    task('foundation-quality-review', 10, 'site-foundation', 'Complete internal foundation quality review', 'Inspect slab preparation and document corrections before the pour is released.', 'Construction Management', 'quality', ['pre-pour-engineering-inspection'], { critical: true, requiresEvidence: true }),
    task('jurisdiction-foundation-inspection', 11, 'site-foundation', 'Pass jurisdiction foundation inspection', 'Obtain the jurisdiction approval required before concrete placement.', 'Inspections', 'inspection', ['pre-pour-engineering-inspection'], { conditions: when('jurisdictionFoundationInspection', true), critical: true, requiresEvidence: true }),
    task('pour-foundation', 12, 'site-foundation', 'Pour foundation slab', 'Place, finish, and begin curing the concrete foundation.', 'Foundation', 'work', ['pre-pour-engineering-inspection', 'foundation-quality-review'], { critical: true, requiresEvidence: true }),
    task('foundation-complete', 12, 'site-foundation', 'Foundation complete', 'Record the completed foundation milestone after concrete placement.', 'Foundation', 'milestone', ['pour-foundation'], { critical: true, requiresEvidence: true }),
    task('remove-foundation-forms', 13, 'site-foundation', 'Remove foundation forms', 'Strip and remove used forms after the slab has reached the required condition.', 'Foundation', 'work', ['pour-foundation']),
    task('check-slab-flatness', 14, 'site-foundation', 'Check slab flatness', 'Mark unacceptable slab peaks, dips, or surface defects for correction before finish flooring.', 'Flooring', 'quality', ['remove-foundation-forms'], { requiresEvidence: true }),
    task('rough-grade-around-slab', 14, 'site-foundation', 'Rough grade around slab', 'Restore drainage swales and clear future flatwork areas around the foundation.', 'Grading', 'work', ['remove-foundation-forms']),
    task('foundation-cure-review', 15, 'site-foundation', 'Review foundation cure and readiness', 'Confirm cure time, surface condition, anchor locations, and safe readiness for framing deliveries.', 'Foundation', 'quality', ['foundation-complete'], { requiresEvidence: true }),
    task('schedule-grinder-pump-install', 16, 'site-foundation', 'Schedule grinder-pump installation', 'Coordinate the future basin and service connection installation.', 'Plumbing', 'record', ['order-grinder-pump'], { conditions: when('grinderPump', true) }),

    task('deliver-framing-package', 17, 'framing-dry-in', 'Deliver framing package', 'Deliver floor and roof trusses, wall panels, and loose framing lumber; inspect for damage and shortages.', 'Lumber', 'delivery', ['foundation-cure-review'], { critical: true, requiresEvidence: true }),
    task('underground-electric-service', 18, 'framing-dry-in', 'Install underground electrical service', 'Run utility conduit from the service point to the future permanent meter location.', 'Electrical', 'work', ['rough-grade-around-slab']),
    task('call-underground-gas', 18, 'framing-dry-in', 'Request underground gas service', 'Request the gas service early enough to accommodate utility lead time.', 'Utilities', 'record', ['rough-grade-around-slab'], { conditions: when('energySource', 'gas') }),
    task('frame-labor-start', 18, 'framing-dry-in', 'Start framing', 'Begin laying out and erecting the structural frame.', 'Framing', 'work', ['deliver-framing-package'], { critical: true }),
    task('record-frame-start', 18, 'framing-dry-in', 'Record framing start', 'Record the exact date structural framing begins.', 'Construction Management', 'record', ['frame-labor-start'], { requiresEvidence: true }),
    task('deliver-second-floor-lumber', 18, 'framing-dry-in', 'Deliver upper-floor lumber', 'Deliver the upper-floor framing package for a two-story home.', 'Lumber', 'delivery', ['deliver-framing-package'], { conditions: when('stories', 'two') }),
    task('stress-foundation-cables', 19, 'framing-dry-in', 'Inspect and stress foundation cables', 'Inspect and tension post-tension cables after the foundation pour.', 'Engineering', 'inspection', ['foundation-complete'], { critical: true, requiresEvidence: true }),
    task('frame-labor-progress', 19, 'framing-dry-in', 'Continue structural framing', 'Continue floor, wall, stair, and roof framing in plan sequence.', 'Framing', 'work', ['frame-labor-start']),
    task('frame-roof-structure', 20, 'framing-dry-in', 'Frame roof structure', 'Continue framing and set the roof structure and required loose roof lumber.', 'Framing', 'work', ['frame-labor-progress']),
    task('truss-quality-check', 21, 'framing-dry-in', 'Inspect trusses', 'Verify trusses are complete, correctly set, and free of unapproved damage; arrange engineered repairs where needed.', 'Construction Management', 'quality', ['frame-roof-structure'], { critical: true, requiresEvidence: true }),
    task('frame-rough-punch', 21, 'framing-dry-in', 'Complete initial framing punch', 'Correct structural framing punch items before sheathing and cornice conceal the work.', 'Framing', 'quality', ['truss-quality-check']),
    task('deliver-cornice-material', 21, 'framing-dry-in', 'Deliver cornice and sheathing material', 'Deliver soffit, tape, sheathing, and related exterior framing materials.', 'Lumber', 'delivery', ['frame-roof-structure']),
    task('start-cornice-sheathing', 22, 'framing-dry-in', 'Start cornice and sheathing', 'Begin exterior sheathing, cornice, and soffit framing.', 'Framing', 'work', ['deliver-cornice-material', 'frame-rough-punch']),
    task('shell-sheathing-quality', 22, 'framing-dry-in', 'Inspect shell sheathing', 'Inspect sheathing attachment, openings, and weather-resistive details before they are concealed.', 'Construction Management', 'quality', ['start-cornice-sheathing'], { requiresEvidence: true }),
    task('cornice-progress', 23, 'framing-dry-in', 'Continue cornice and sheathing', 'Continue cornice, soffit, and sheathing installation.', 'Framing', 'work', ['start-cornice-sheathing']),
    task('deliver-roof-decking', 24, 'framing-dry-in', 'Deliver roof decking', 'Deliver and promptly secure roof-decking material at the site.', 'Lumber', 'delivery', ['frame-roof-structure']),
    task('complete-frame-and-decking', 24, 'framing-dry-in', 'Complete frame and decking', 'Complete structural framing, roof decking, and associated punch work.', 'Framing', 'milestone', ['cornice-progress', 'deliver-roof-decking'], { critical: true, requiresEvidence: true }),
    task('resolve-shell-quality-items', 25, 'framing-dry-in', 'Resolve shell quality items', 'Correct identified framing, cornice, sheathing, and decking defects.', 'Framing', 'quality', ['shell-sheathing-quality', 'complete-frame-and-decking'], { requiresEvidence: true }),
    task('windbrace-inspection', 26, 'framing-dry-in', 'Complete wind-bracing inspection', 'Inspect sheathing type, hold-downs, taping, and nailing patterns where required.', 'Engineering', 'inspection', ['complete-frame-and-decking'], { conditions: when('jurisdictionFrameInspection', true), critical: true, requiresEvidence: true }),
    task('start-roof-dry-in', 26, 'framing-dry-in', 'Start roof dry-in', 'Install roof underlayment and initial flashing before shingles.', 'Roofing', 'work', ['complete-frame-and-decking']),
    task('release-cabinet-order', 26, 'framing-dry-in', 'Release cabinet order', 'Release approved cabinet selections and dimensions for production.', 'Cabinets', 'record', ['complete-frame-and-decking']),
    task('measure-cabinets', 27, 'framing-dry-in', 'Field-measure cabinets', 'Verify framed cabinet openings and critical dimensions before fabrication.', 'Cabinets', 'inspection', ['complete-frame-and-decking']),
    task('site-clean-one', 27, 'framing-dry-in', 'Complete first exterior site clean', 'Remove framing debris and empty site waste containers.', 'Site Services', 'work', ['complete-frame-and-decking']),
    task('install-fireplace-box', 27, 'framing-dry-in', 'Install fireplace box', 'Deliver and set the fireplace unit before rough systems and wall closure.', 'Fireplace', 'work', ['complete-frame-and-decking'], { conditions: when('fireplaceFinish', 'mantel', 'brick', 'stone', 'tile') }),
    task('complete-roof-dry-in', 27, 'framing-dry-in', 'Complete roof dry-in', 'Complete primary shingles and flashing needed to make the shell weather-resistant.', 'Roofing', 'milestone', ['start-roof-dry-in'], { critical: true, requiresEvidence: true }),
    task('temporary-safety-railing', 27, 'framing-dry-in', 'Install temporary safety railing', 'Install temporary guards at stairs and open edges.', 'Stairs', 'work', ['complete-frame-and-decking'], { conditions: when('stories', 'two'), critical: true }),
    task('install-tub-pre-batts', 28, 'framing-dry-in', 'Install tub-area pre-batts and sheathing', 'Insulate and sheath exterior tub walls before tubs are set.', 'Insulation', 'work', ['complete-frame-and-decking']),
    task('plumbing-topout-start', 28, 'framing-dry-in', 'Start plumbing top-out', 'Install above-slab supply, waste, and vent piping and route roof penetrations.', 'Plumbing', 'work', ['complete-frame-and-decking']),
    task('complete-curb-cut', 28, 'framing-dry-in', 'Complete driveway curb cut', 'Cut and remove curb at the driveway apron where required by the approved site plan.', 'Site Work', 'work', ['rough-grade-around-slab']),
    task('framed-shell-complete', 28, 'framing-dry-in', 'Framed shell complete', 'Record completion of frame, cornice, sheathing, and decking.', 'Framing', 'milestone', ['resolve-shell-quality-items'], { critical: true, requiresEvidence: true }),
    task('plumbing-topout-complete', 29, 'framing-dry-in', 'Complete plumbing top-out', 'Complete above-slab plumbing rough work and prepare it for inspection.', 'Plumbing', 'milestone', ['plumbing-topout-start'], { critical: true }),
    task('install-grinder-pump-basin', 29, 'framing-dry-in', 'Install grinder-pump basin', 'Install the grinder-pump basin and required service piping.', 'Plumbing', 'work', ['schedule-grinder-pump-install'], { conditions: when('grinderPump', true) }),
    task('deliver-roof-flashing', 29, 'framing-dry-in', 'Deliver supplemental roof flashing', 'Deliver flashing needed for later masonry and exterior interfaces.', 'Roofing', 'delivery', ['complete-roof-dry-in']),
    task('hvac-rough-start', 30, 'framing-dry-in', 'Start HVAC rough-in', 'Begin duct, refrigerant, drain, ventilation, and equipment rough-in.', 'HVAC', 'work', ['framed-shell-complete']),
    task('set-tubs', 30, 'framing-dry-in', 'Set tubs', 'Set tubs after exterior-wall pre-batts and required backing are complete.', 'Plumbing', 'work', ['install-tub-pre-batts', 'plumbing-topout-complete']),
    task('install-masonry-flashing', 30, 'framing-dry-in', 'Install masonry flashing and lintels', 'Install through-wall flashing and sloped lintels at masonry openings.', 'Masonry', 'work', ['framed-shell-complete'], { conditions: when('exteriorFinish', 'brick', 'mixed') }),
    task('install-patio-door', 31, 'framing-dry-in', 'Install patio or sliding door', 'Set, flash, and verify operation of the patio door assembly.', 'Doors', 'work', ['framed-shell-complete']),
    task('hvac-rough-complete', 31, 'framing-dry-in', 'Complete HVAC rough-in', 'Complete HVAC rough work and prepare it for inspection.', 'HVAC', 'milestone', ['hvac-rough-start'], { critical: true }),
    task('install-windows', 31, 'framing-dry-in', 'Install windows', 'Deliver, set, flash, and verify all window units.', 'Windows', 'work', ['framed-shell-complete'], { critical: true }),
    task('electrical-rough-start', 32, 'framing-dry-in', 'Start electrical rough-in', 'Begin branch wiring, boxes, service equipment, and required controls.', 'Electrical', 'work', ['framed-shell-complete']),
    task('verify-windbrace-approval', 32, 'framing-dry-in', 'Verify wind-bracing approval', 'Record the passed wind-bracing inspection before concealment.', 'Inspections', 'inspection', ['windbrace-inspection'], { conditions: when('jurisdictionFrameInspection', true), critical: true, requiresEvidence: true }),
    task('measure-stair-rail', 32, 'framing-dry-in', 'Measure permanent stair rail', 'Field-measure the selected railing after framing is stable.', 'Stairs', 'work', ['complete-frame-and-decking'], { conditions: when('stories', 'two') }),
    task('electrical-rough-complete', 33, 'framing-dry-in', 'Complete electrical rough-in', 'Complete electrical rough work and prepare it for inspection.', 'Electrical', 'milestone', ['electrical-rough-start'], { critical: true }),
    task('release-brick-delivery', 34, 'framing-dry-in', 'Release masonry delivery', 'Release the brick and accessory package within the supplier delivery window.', 'Masonry', 'record', ['install-masonry-flashing'], { conditions: when('exteriorFinish', 'brick', 'mixed') }),
    task('low-voltage-rough', 34, 'framing-dry-in', 'Complete low-voltage rough-in', 'Install communications, security, and other selected low-voltage wiring.', 'Low Voltage', 'work', ['framed-shell-complete']),
    task('install-exterior-doors', 35, 'framing-dry-in', 'Install exterior doors', 'Install, flash, adjust, and verify operation of exterior doors.', 'Doors', 'work', ['framed-shell-complete'], { critical: true }),
    task('frame-quality-inspection', 35, 'framing-dry-in', 'Complete frame quality inspection', 'Inspect the frame after structural checks and document required corrections.', 'Construction Management', 'quality', ['verify-windbrace-approval'], { critical: true, requiresEvidence: true }),
    task('flatwork-forming', 35, 'framing-dry-in', 'Form exterior flatwork', 'Form walks, driveways, porches, and other flatwork and prepare for any required inspection.', 'Concrete', 'work', ['complete-curb-cut']),
    task('deliver-siding-package', 35, 'framing-dry-in', 'Deliver siding package', 'Deliver the complete siding and accessory package.', 'Siding', 'delivery', ['framed-shell-complete']),
    task('termite-treatment', 35, 'framing-dry-in', 'Apply framing termite treatment', 'Apply the specified borate or equivalent treatment and document coverage.', 'Pest Control', 'work', ['framed-shell-complete'], { requiresEvidence: true }),
    task('install-shower-pan', 35, 'framing-dry-in', 'Install and waterproof shower pan', 'Install the selected shower pan and initial wall waterproofing.', 'Tile', 'work', ['set-tubs']),
    task('deliver-address-block', 35, 'framing-dry-in', 'Deliver address block', 'Deliver the undamaged address marker to the designated secure location.', 'Masonry', 'delivery', ['framed-shell-complete']),
    task('fire-sprinkler-rough', 35, 'framing-dry-in', 'Install fire-sprinkler rough-in', 'Install and pressure-test the residential fire-sprinkler rough system.', 'Fire Protection', 'work', ['framed-shell-complete'], { conditions: when('fireSprinklers', true), critical: true, requiresEvidence: true }),

    task('exterior-wall-preinspection', 36, 'rough-envelope', 'Inspect exterior wall preparation', 'Inspect flashing, drainage-plane preparation, and wall details before lath or masonry concealment.', 'Construction Management', 'quality', ['install-windows', 'install-exterior-doors'], { critical: true, requiresEvidence: true }),
    task('flatwork-complete', 36, 'rough-envelope', 'Complete exterior flatwork', 'Pour flatwork, remove forms, and correct visible defects.', 'Concrete', 'milestone', ['flatwork-forming'], { requiresEvidence: true }),
    task('siding-start', 36, 'rough-envelope', 'Start siding installation', 'Begin siding and reach a stable weather-resistant installation.', 'Siding', 'work', ['deliver-siding-package', 'exterior-wall-preinspection']),
    task('drainage-plane-inspection', 36, 'rough-envelope', 'Complete drainage-plane inspection', 'Inspect the exterior drainage plane before lath installation where required.', 'Inspections', 'inspection', ['exterior-wall-preinspection'], { conditions: when('jurisdictionExteriorInspection', true), critical: true, requiresEvidence: true }),
    task('buyer-pre-drywall-orientation', 37, 'rough-envelope', 'Conduct buyer pre-drywall orientation', 'Walk the framed home with the buyer, explain concealed systems, and record questions before insulation.', 'Customer Care', 'customer', ['electrical-rough-complete', 'plumbing-topout-complete', 'hvac-rough-complete'], { requiresEvidence: true }),
    task('siding-complete', 37, 'rough-envelope', 'Complete siding installation', 'Complete siding, verify the selected elevation, and prepare it for exterior paint.', 'Siding', 'milestone', ['siding-start'], { requiresEvidence: true }),
    task('roof-shingles-progress', 37, 'rough-envelope', 'Install roof shingles', 'Install the primary roof covering and accessories.', 'Roofing', 'work', ['complete-roof-dry-in']),
    task('stucco-lath-start', 37, 'rough-envelope', 'Start exterior lath', 'Begin lath installation after required wall and drainage-plane reviews.', 'Stucco', 'work', ['exterior-wall-preinspection'], { conditions: when('exteriorFinish', 'stucco', 'mixed') }),
    task('verify-drainage-plane-approval', 37, 'rough-envelope', 'Verify drainage-plane approval', 'Record the passed drainage-plane inspection before lath concealment.', 'Inspections', 'inspection', ['drainage-plane-inspection'], { conditions: when('jurisdictionExteriorInspection', true), critical: true, requiresEvidence: true }),
    task('first-air-seal', 38, 'rough-envelope', 'Complete first air-sealing pass', 'Seal required framing gaps after windows, exterior doors, and rough mechanical systems are installed.', 'Insulation', 'work', ['install-windows', 'install-exterior-doors', 'hvac-rough-complete']),
    task('cornice-paint', 38, 'rough-envelope', 'Paint cornice and exterior trim', 'Prepare, caulk, and paint exposed cornice and trim areas.', 'Painting', 'work', ['siding-complete'], { conditions: when('exteriorFinish', 'brick', 'mixed') }),
    task('roof-siding-interface', 38, 'rough-envelope', 'Complete roof-to-siding interfaces', 'Complete drip edge, fascia flashing, and roof details affected by siding.', 'Roofing', 'work', ['siding-complete', 'roof-shingles-progress']),
    task('stucco-lath-complete', 39, 'rough-envelope', 'Complete exterior lath', 'Complete lath backing and prepare the walls for stucco application.', 'Stucco', 'milestone', ['stucco-lath-start'], { conditions: when('exteriorFinish', 'stucco', 'mixed'), requiresEvidence: true }),
    task('pre-drywall-quality', 39, 'rough-envelope', 'Complete pre-drywall quality inspection', 'Inspect framing and rough systems, document deficiencies, and verify corrections before insulation and drywall.', 'Construction Management', 'quality', ['buyer-pre-drywall-orientation', 'first-air-seal'], { critical: true, requiresEvidence: true }),
    task('roof-covering-complete', 39, 'rough-envelope', 'Complete roof covering', 'Complete shingles, boots, caps, and primary roof flashing.', 'Roofing', 'milestone', ['roof-shingles-progress'], { critical: true, requiresEvidence: true }),
    task('exterior-paint-start', 39, 'rough-envelope', 'Start exterior paint', 'Begin coating siding and exterior trim after substrate completion.', 'Painting', 'work', ['siding-complete']),
    task('frame-inspection', 40, 'rough-envelope', 'Complete frame and mechanical inspection', 'Inspect structure and installed rough systems before concealment.', 'Inspections', 'inspection', ['pre-drywall-quality'], { conditions: when('jurisdictionFrameInspection', true), critical: true, requiresEvidence: true }),
    task('exterior-wall-inspection', 40, 'rough-envelope', 'Complete exterior wall inspection', 'Inspect exterior wall ties, flashing, and prepared wall assembly before masonry or stucco.', 'Inspections', 'inspection', ['exterior-wall-preinspection'], { conditions: when('jurisdictionExteriorInspection', true), critical: true, requiresEvidence: true }),
    task('stucco-precoat-quality', 40, 'rough-envelope', 'Inspect stucco substrate', 'Inspect completed lath and mark corrections before stucco application.', 'Construction Management', 'quality', ['stucco-lath-complete'], { conditions: when('exteriorFinish', 'stucco', 'mixed'), requiresEvidence: true }),
    task('release-fireplace-finish', 40, 'rough-envelope', 'Release fireplace finish material', 'Release the selected fireplace finish for delivery after field dimensions are verified.', 'Fireplace', 'record', ['install-fireplace-box'], { conditions: when('fireplaceFinish', 'mantel', 'brick', 'stone', 'tile') }),
    task('exterior-paint-complete', 40, 'rough-envelope', 'Complete exterior paint', 'Complete the primary exterior siding and trim coating.', 'Painting', 'milestone', ['exterior-paint-start'], { requiresEvidence: true }),
    task('deliver-masonry-material', 41, 'rough-envelope', 'Deliver exterior masonry material', 'Deliver and stage the selected brick or stone without blocking site access.', 'Masonry', 'delivery', ['release-brick-delivery'], { conditions: when('exteriorFinish', 'brick', 'mixed') }),
    task('verify-frame-approval', 41, 'rough-envelope', 'Verify frame and mechanical approval', 'Record the passed frame and mechanical inspection before insulation.', 'Inspections', 'inspection', ['frame-inspection'], { conditions: when('jurisdictionFrameInspection', true), critical: true, requiresEvidence: true }),
    task('verify-exterior-approval', 41, 'rough-envelope', 'Verify exterior wall approval', 'Record the passed exterior wall inspection before cladding concealment.', 'Inspections', 'inspection', ['exterior-wall-inspection'], { conditions: when('jurisdictionExteriorInspection', true), critical: true, requiresEvidence: true }),
    task('lath-inspection', 41, 'rough-envelope', 'Complete lath inspection', 'Inspect lath attachment and flashing before stucco application.', 'Inspections', 'inspection', ['stucco-lath-complete'], { conditions: when('exteriorFinish', 'stucco', 'mixed'), critical: true, requiresEvidence: true }),
    task('mechanical-rough-approved', 41, 'rough-envelope', 'Rough systems approved', 'Record completion of required structural and rough-system approvals.', 'Construction Management', 'milestone', ['pre-drywall-quality'], { critical: true, requiresEvidence: true }),
    task('deliver-drywall', 42, 'rough-envelope', 'Deliver drywall', 'Deliver and safely stage drywall after the home is weather-tight.', 'Drywall', 'delivery', ['roof-covering-complete', 'install-exterior-doors', 'install-windows']),
    task('wall-insulation-complete', 42, 'rough-envelope', 'Install wall insulation', 'Install wall batts completely and correct gaps, compression, and missing areas.', 'Insulation', 'work', ['mechanical-rough-approved', 'first-air-seal'], { critical: true }),
    task('hers-rough-test', 43, 'rough-envelope', 'Complete rough energy-rating test', 'Perform the rough-stage energy inspection and document corrective items.', 'Energy Testing', 'inspection', ['wall-insulation-complete'], { conditions: when('hersTesting', true), requiresEvidence: true }),
    task('insulation-inspection', 43, 'rough-envelope', 'Pass insulation inspection', 'Inspect wall insulation and air-sealing before drywall installation.', 'Inspections', 'inspection', ['wall-insulation-complete'], { critical: true, requiresEvidence: true }),

    task('hang-drywall-start', 44, 'insulation-drywall', 'Start drywall hanging', 'Begin hanging drywall after insulation approval and reach approximately half completion.', 'Drywall', 'work', ['deliver-drywall', 'insulation-inspection']),
    task('install-masonry-wall-ties', 44, 'insulation-drywall', 'Install masonry wall ties', 'Install and inspect wall ties before exterior masonry begins.', 'Masonry', 'work', ['exterior-wall-preinspection'], { conditions: when('exteriorFinish', 'brick', 'mixed'), critical: true }),
    task('masonry-labor-start', 45, 'insulation-drywall', 'Start exterior masonry', 'Begin brick or stone installation with flashing, lintels, and ties in place.', 'Masonry', 'work', ['deliver-masonry-material', 'install-masonry-wall-ties'], { conditions: when('exteriorFinish', 'brick', 'mixed') }),
    task('hang-drywall-complete', 45, 'insulation-drywall', 'Complete drywall hanging', 'Complete drywall hanging and correct attachment or board-placement defects before finishing.', 'Drywall', 'milestone', ['hang-drywall-start'], { critical: true, requiresEvidence: true }),
    task('deliver-masonry-lintels', 45, 'insulation-drywall', 'Verify masonry lintels on site', 'Confirm all required lintels and opening accessories are available before masonry reaches openings.', 'Masonry', 'delivery', ['deliver-masonry-material'], { conditions: when('exteriorFinish', 'brick', 'mixed') }),
    task('drywall-finish-start', 46, 'insulation-drywall', 'Start drywall tape and finish', 'Begin the multi-day taping, joint compound, sanding, and texture process.', 'Drywall', 'work', ['hang-drywall-complete']),
    task('stucco-application-start', 46, 'insulation-drywall', 'Start stucco application', 'Begin the specified stucco coats after lath approval and substrate corrections.', 'Stucco', 'work', ['lath-inspection', 'stucco-precoat-quality'], { conditions: when('exteriorFinish', 'stucco', 'mixed') }),
    task('wallboard-quality-inspection', 46, 'insulation-drywall', 'Inspect hung wallboard', 'Inspect board attachment, joints, openings, and fire-resistance details before tape and compound conceal them.', 'Inspections', 'inspection', ['hang-drywall-complete'], { critical: true, requiresEvidence: true }),
    task('drywall-finish-day-two', 47, 'insulation-drywall', 'Continue drywall finishing', 'Continue tape and compound work and correct visible board defects.', 'Drywall', 'work', ['drywall-finish-start']),
    task('install-garage-door', 47, 'insulation-drywall', 'Install garage door', 'Install, adjust, and test the garage door and track system so the home can be secured.', 'Garage Door', 'work', ['hang-drywall-complete'], { critical: true }),
    task('drywall-finish-day-three', 48, 'insulation-drywall', 'Continue drywall texture preparation', 'Continue finish coats, sanding, and texture preparation.', 'Drywall', 'work', ['drywall-finish-day-two']),
    task('waterproof-shower-surrounds', 48, 'insulation-drywall', 'Waterproof shower surrounds', 'Install the specified waterproof membrane behind all tiled shower locations.', 'Tile', 'work', ['install-shower-pan'], { critical: true }),
    task('drywall-finish-day-four', 49, 'insulation-drywall', 'Complete drywall finish coats', 'Complete final compound, sanding, texture, and surface corrections.', 'Drywall', 'work', ['drywall-finish-day-three']),
    task('shower-waterproofing-quality', 49, 'insulation-drywall', 'Inspect shower waterproofing', 'Inspect membrane coverage, seams, corners, and penetrations and document corrections before tile.', 'Construction Management', 'quality', ['waterproof-shower-surrounds'], { critical: true, requiresEvidence: true }),
    task('stucco-application-complete', 49, 'insulation-drywall', 'Complete stucco application', 'Complete stucco coats, pass required checks, and clear scaffolding and loose material.', 'Stucco', 'milestone', ['stucco-application-start'], { conditions: when('exteriorFinish', 'stucco', 'mixed'), requiresEvidence: true }),
    task('drywall-complete', 50, 'insulation-drywall', 'Drywall complete', 'Complete hanging, finishing, texture, corrections, and cleanup so interior finishes can begin.', 'Drywall', 'milestone', ['drywall-finish-day-four', 'wallboard-quality-inspection'], { critical: true, requiresEvidence: true }),
    task('deliver-fireplace-mantel', 50, 'insulation-drywall', 'Deliver fireplace mantel', 'Deliver and protect the field-verified mantel for later installation.', 'Fireplace', 'delivery', ['release-fireplace-finish'], { conditions: when('fireplaceFinish', 'mantel') }),
    task('masonry-progress-quality', 50, 'insulation-drywall', 'Inspect masonry progress', 'Check coursing, flashing, weeps, joints, and opening details while corrections remain accessible.', 'Construction Management', 'quality', ['masonry-labor-start'], { conditions: when('exteriorFinish', 'brick', 'mixed'), requiresEvidence: true }),
    task('stucco-hydration-one', 50, 'insulation-drywall', 'Hydrate stucco day one', 'Wet-cure all stucco areas in accordance with the specified installation standard.', 'Stucco', 'work', ['stucco-application-complete'], { conditions: when('exteriorFinish', 'stucco', 'mixed') }),

    task('deliver-cabinets', 51, 'trim-paint', 'Deliver cabinets', 'Deliver cabinets into the secured, clean home after drywall and texture are complete.', 'Cabinets', 'delivery', ['drywall-complete', 'install-garage-door', 'install-exterior-doors'], { critical: true }),
    task('second-air-seal', 51, 'trim-paint', 'Complete second air-sealing pass', 'Seal exterior wall penetrations around outlets, ducts, and other openings after drywall.', 'Insulation', 'work', ['drywall-complete']),
    task('stucco-hydration-two', 51, 'trim-paint', 'Hydrate stucco day two', 'Continue required wet curing of all stucco surfaces.', 'Stucco', 'work', ['stucco-hydration-one'], { conditions: when('exteriorFinish', 'stucco', 'mixed') }),
    task('masonry-complete', 52, 'trim-paint', 'Complete exterior masonry', 'Complete exterior brick and stone, clean the work, and remove excess material.', 'Masonry', 'milestone', ['masonry-progress-quality', 'deliver-masonry-lintels'], { conditions: when('exteriorFinish', 'brick', 'mixed'), requiresEvidence: true }),
    task('install-cabinets', 52, 'trim-paint', 'Install cabinets', 'Install kitchen and bath cabinets plumb, level, secure, and ready for countertop measurement.', 'Cabinets', 'work', ['deliver-cabinets'], { critical: true }),
    task('cabinet-install-complete', 52, 'trim-paint', 'Cabinet installation complete', 'Verify all cabinet boxes and panels are installed and ready for the next finish trades.', 'Cabinets', 'milestone', ['install-cabinets'], { critical: true, requiresEvidence: true }),
    task('stucco-ph-test', 52, 'trim-paint', 'Test stucco surface pH', 'Verify stucco has cured to the coating manufacturer’s acceptable pH range.', 'Stucco', 'inspection', ['stucco-hydration-two'], { conditions: when('exteriorFinish', 'stucco', 'mixed'), requiresEvidence: true }),
    task('deliver-interior-trim', 52, 'trim-paint', 'Deliver interior trim and doors', 'Deliver and secure the interior door, casing, base, and hardware package.', 'Trim Carpentry', 'delivery', ['drywall-complete', 'install-garage-door']),
    task('deliver-cabinet-hardware', 52, 'trim-paint', 'Deliver cabinet hardware', 'Deliver and secure the selected cabinet knobs, pulls, and related hardware.', 'Cabinets', 'delivery', ['cabinet-install-complete']),
    task('measure-countertops', 53, 'trim-paint', 'Field-measure countertops', 'Template all countertop areas after cabinets are secured and wall alignment issues are corrected.', 'Countertops', 'work', ['cabinet-install-complete'], { critical: true }),
    task('measure-window-coverings', 53, 'trim-paint', 'Measure window coverings', 'Measure finished window openings for selected blinds or shutters.', 'Window Coverings', 'work', ['install-windows'], { conditions: when('windowCoverings', true) }),
    task('stucco-exterior-paint', 53, 'trim-paint', 'Paint stucco exterior', 'Apply the specified exterior coating after cure and pH approval.', 'Painting', 'work', ['stucco-ph-test'], { conditions: when('exteriorFinish', 'stucco', 'mixed') }),
    task('exterior-cladding-complete', 53, 'trim-paint', 'Exterior cladding complete', 'Verify siding, paint, masonry or stucco, flashing, and cleanup are complete for the selected elevation.', 'Construction Management', 'milestone', ['roof-covering-complete'], { critical: true, requiresEvidence: true }),
    task('complete-roof-over-masonry', 53, 'trim-paint', 'Complete roofing at masonry interfaces', 'Finish roof and flashing areas deferred until masonry completion.', 'Roofing', 'work', ['roof-covering-complete'], { conditions: when('exteriorFinish', 'brick', 'mixed') }),
    task('interior-trim-start', 53, 'trim-paint', 'Start interior trim', 'Install interior doors, casing, base, and cabinet-adjacent trim after drywall completion.', 'Trim Carpentry', 'work', ['deliver-interior-trim', 'cabinet-install-complete']),
    task('install-stair-rail', 53, 'trim-paint', 'Install permanent stair rail', 'Install the selected permanent railing before final paint or stain.', 'Stairs', 'work', ['measure-stair-rail'], { conditions: when('stories', 'two') }),
    task('install-fireplace-brick', 53, 'trim-paint', 'Install brick fireplace surround', 'Install the selected brick surround and prepare it for final cleaning.', 'Fireplace', 'work', ['install-fireplace-box'], { conditions: when('fireplaceFinish', 'brick') }),
    task('install-fireplace-stone', 53, 'trim-paint', 'Install stone fireplace surround', 'Install the selected stone surround and prepare it for final cleaning.', 'Fireplace', 'work', ['install-fireplace-box'], { conditions: when('fireplaceFinish', 'stone') }),
    task('interior-trim-complete', 54, 'trim-paint', 'Complete interior trim', 'Complete interior doors, trim, cabinet transitions, and initial adjustment work.', 'Trim Carpentry', 'milestone', ['interior-trim-start'], { critical: true, requiresEvidence: true }),
    task('roof-masonry-interface-complete', 54, 'trim-paint', 'Verify roof and masonry interfaces', 'Verify deferred roof areas and flashing around masonry are watertight and complete.', 'Roofing', 'quality', ['complete-roof-over-masonry'], { conditions: when('exteriorFinish', 'brick', 'mixed'), requiresEvidence: true }),
    task('deliver-fireplace-finish-material', 55, 'trim-paint', 'Deliver fireplace finish material', 'Deliver and protect the selected decorative finish material before installation.', 'Fireplace', 'delivery', ['release-fireplace-finish'], { conditions: when('fireplaceFinish', 'stone', 'tile') }),
    task('install-outdoor-living-package', 55, 'trim-paint', 'Install outdoor-living package', 'Install the selected outdoor kitchen or living package and coordinate utility connections.', 'Outdoor Living', 'work', ['exterior-cladding-complete'], { conditions: when('outdoorLiving', true) }),
    task('interior-paint-start', 55, 'trim-paint', 'Start interior paint', 'Mask finished surfaces, caulk trim, prime, and begin interior coatings.', 'Painting', 'work', ['interior-trim-complete', 'cabinet-install-complete']),
    task('interior-paint-day-two', 56, 'trim-paint', 'Continue interior paint', 'Complete primer and progress wall, ceiling, door, and trim coatings.', 'Painting', 'work', ['interior-paint-start']),
    task('site-clean-two', 57, 'trim-paint', 'Prepare site for final grading', 'Remove large debris, excess rock, and trash from around the home.', 'Site Services', 'work', ['exterior-cladding-complete']),
    task('interior-paint-complete', 57, 'trim-paint', 'Complete interior paint', 'Complete primary interior coatings and remove masking and paint debris.', 'Painting', 'milestone', ['interior-paint-day-two'], { critical: true, requiresEvidence: true }),

    task('install-countertops', 58, 'surfaces-fixtures', 'Install countertops', 'Install the selected countertop and vanity-top materials after cabinet and wall preparation.', 'Countertops', 'work', ['measure-countertops', 'interior-paint-complete'], { critical: true }),
    task('install-rustic-fireplace', 58, 'surfaces-fixtures', 'Complete rustic fireplace finish', 'Complete the selected stacked-stone fireplace installation.', 'Fireplace', 'work', ['deliver-fireplace-finish-material'], { conditions: when('fireplaceFinish', 'stone') }),
    task('hvac-setout', 58, 'surfaces-fixtures', 'Complete HVAC setout', 'Set equipment, grilles, registers, controls, and finish components after paint and exterior closure.', 'HVAC', 'work', ['interior-paint-complete', 'exterior-cladding-complete']),
    task('tile-floor-and-surround-start', 59, 'surfaces-fixtures', 'Start tile floors and surrounds', 'Prepare substrates and begin floor and shower-surround tile installation.', 'Tile', 'work', ['shower-waterproofing-quality', 'install-countertops']),
    task('install-fireplace-tile', 60, 'surfaces-fixtures', 'Install tile fireplace surround', 'Install and finish the selected tile fireplace surround.', 'Fireplace', 'work', ['install-countertops'], { conditions: when('fireplaceFinish', 'tile') }),
    task('backsplash-start', 60, 'surfaces-fixtures', 'Start backsplash installation', 'Install backsplash tile and leave it ready for grout and sealant.', 'Tile', 'work', ['install-countertops']),
    task('tile-progress-day-two', 60, 'surfaces-fixtures', 'Continue tile installation', 'Continue floor and surround tile and prepare completed areas for grout.', 'Tile', 'work', ['tile-floor-and-surround-start']),
    task('install-resilient-flooring', 61, 'surfaces-fixtures', 'Install resilient flooring', 'Prepare and install selected plank, sheet, or resilient flooring in designated areas.', 'Flooring', 'work', ['interior-paint-complete']),
    task('tile-and-backsplash-complete', 61, 'surfaces-fixtures', 'Complete tile and backsplash', 'Complete tile, grout, caulk, surround, and backsplash work and clean the areas.', 'Tile', 'milestone', ['tile-progress-day-two', 'backsplash-start'], { critical: true, requiresEvidence: true }),
    task('confirm-closing-target', 61, 'surfaces-fixtures', 'Confirm completion and closing target', 'Set the target completion, buyer orientation, and closing dates and lock the working schedule.', 'Construction Management', 'record', ['tile-and-backsplash-complete', 'interior-paint-complete'], { critical: true, requiresEvidence: true }),
    task('deliver-finish-hardware', 62, 'surfaces-fixtures', 'Deliver finish hardware', 'Deliver and secure door, bath, cabinet, and lockout hardware packages.', 'Finish Hardware', 'delivery', ['interior-trim-complete']),
    task('measure-mirrors-shower-doors', 62, 'surfaces-fixtures', 'Measure mirrors and shower doors', 'Measure after vanity tops and shower tile are installed; grout may remain outstanding.', 'Glass', 'work', ['install-countertops', 'tile-and-backsplash-complete']),
    task('plumbing-trim', 62, 'surfaces-fixtures', 'Complete plumbing trim', 'Install toilets, sinks, faucets, stops, and other plumbing finish fixtures.', 'Plumbing', 'work', ['install-countertops', 'tile-and-backsplash-complete'], { critical: true }),
    task('foundation-underpinning-finish', 62, 'surfaces-fixtures', 'Complete visible foundation finish', 'Apply the specified finish to exposed foundation surfaces without damaging completed grade work.', 'Concrete', 'work', ['exterior-cladding-complete']),
    task('fire-sprinkler-trim', 62, 'surfaces-fixtures', 'Complete fire-sprinkler trim', 'Install finish heads and escutcheons and prepare the system for final testing.', 'Fire Protection', 'work', ['fire-sprinkler-rough', 'interior-paint-complete'], { conditions: when('fireSprinklers', true), critical: true }),
    task('deliver-loam', 63, 'surfaces-fixtures', 'Deliver finish-grade soil', 'Deliver and stage approved soil after the exterior clean and before final grading.', 'Landscaping', 'delivery', ['site-clean-two']),
    task('electrical-trim', 63, 'surfaces-fixtures', 'Complete electrical trim', 'Install devices, plates, lights, fans, controls, and finish electrical equipment.', 'Electrical', 'work', ['interior-paint-complete', 'electrical-rough-complete'], { critical: true }),
    task('low-voltage-trim', 63, 'surfaces-fixtures', 'Complete low-voltage trim', 'Install and test selected low-voltage finish devices.', 'Low Voltage', 'work', ['low-voltage-rough', 'interior-paint-complete']),
    task('final-grade-start', 63, 'surfaces-fixtures', 'Start final grading', 'Shape final drainage, clean disturbed areas, and spread approved finish soil.', 'Grading', 'work', ['deliver-loam', 'flatwork-complete']),
    task('electrical-trim-milestone', 63, 'surfaces-fixtures', 'Electrical trim complete', 'Verify all interior and exterior electrical trim is installed and ready for permanent-power inspection.', 'Electrical', 'milestone', ['electrical-trim'], { critical: true, requiresEvidence: true }),
    task('stucco-punch', 63, 'surfaces-fixtures', 'Complete stucco punch', 'Repair identified stucco defects from the original installation.', 'Stucco', 'quality', ['stucco-exterior-paint'], { conditions: when('exteriorFinish', 'stucco', 'mixed'), requiresEvidence: true }),
    task('permanent-power-inspection', 64, 'surfaces-fixtures', 'Pass permanent-power inspection', 'Obtain approval to release permanent electrical service after electrical trim is complete.', 'Inspections', 'inspection', ['electrical-trim-milestone'], { critical: true, requiresEvidence: true }),
    task('gas-service-inspection', 64, 'surfaces-fixtures', 'Pass gas service inspection', 'Inspect the completed gas service and release the meter where required.', 'Inspections', 'inspection', ['call-underground-gas', 'plumbing-trim'], { conditions: when('energySource', 'gas'), critical: true, requiresEvidence: true }),
    task('prefinal-quality-inspection', 64, 'surfaces-fixtures', 'Start pre-final quality inspection', 'Walk the home for major mechanical, cabinet, door, trim, and long-lead correction items.', 'Construction Management', 'quality', ['electrical-trim-milestone', 'plumbing-trim'], { critical: true, requiresEvidence: true }),
    task('final-grade-complete', 64, 'surfaces-fixtures', 'Complete final grading', 'Complete final drainage contours with finish soil in place.', 'Grading', 'milestone', ['final-grade-start'], { critical: true, requiresEvidence: true }),
    task('blown-insulation', 64, 'surfaces-fixtures', 'Install attic insulation', 'Install blown attic insulation and permanent depth markers after electrical trim.', 'Insulation', 'work', ['electrical-trim-milestone']),
    task('rough-interior-clean', 64, 'surfaces-fixtures', 'Complete rough interior clean', 'Clean the interior before finish flooring and final fixture work.', 'Cleaning', 'work', ['electrical-trim-milestone', 'plumbing-trim']),

    task('complete-exterior-door-upgrades', 65, 'commissioning-site', 'Complete selected exterior door upgrades', 'Deliver and install any selected finish-grade exterior door components.', 'Doors', 'work', ['install-exterior-doors', 'interior-paint-complete']),
    task('install-wood-flooring', 65, 'commissioning-site', 'Install wood flooring', 'Install wood flooring after the conditioned-space acclimation requirement has been satisfied.', 'Flooring', 'work', ['rough-interior-clean', 'hvac-setout']),
    task('install-gutters', 65, 'commissioning-site', 'Install gutters', 'Install gutters and downspouts after exterior cladding and final grade are complete.', 'Gutters', 'work', ['exterior-cladding-complete', 'final-grade-complete']),
    task('energize-home', 66, 'commissioning-site', 'Energize and test permanent power', 'Verify permanent power throughout the home, install the main meter, and remove temporary service equipment when released.', 'Electrical', 'inspection', ['permanent-power-inspection'], { critical: true, requiresEvidence: true }),
    task('fence-posts', 66, 'commissioning-site', 'Install fence posts', 'Set fence posts after final grade and utility locations are confirmed.', 'Fencing', 'work', ['final-grade-complete']),
    task('lockout-trim', 67, 'commissioning-site', 'Complete lockout trim', 'Install door stops, handles, knobs, locks, and remaining trim hardware; verify painted surfaces are ready.', 'Trim Carpentry', 'work', ['deliver-finish-hardware', 'interior-paint-complete']),
    task('install-appliances', 68, 'commissioning-site', 'Deliver and install appliances', 'Install selected kitchen and laundry appliances and verify protected access and prepared openings.', 'Appliances', 'work', ['install-countertops', 'electrical-trim', 'plumbing-trim'], { critical: true }),
    task('drywall-punch', 68, 'commissioning-site', 'Complete drywall punch', 'Repair marked cosmetic drywall defects before final paint.', 'Drywall', 'quality', ['drywall-complete', 'prefinal-quality-inspection'], { requiresEvidence: true }),
    task('site-clean-three', 68, 'commissioning-site', 'Complete third site clean', 'Clean the garage and exterior work areas before final exterior and landscape work.', 'Site Services', 'work', ['final-grade-complete']),
    task('fence-complete', 68, 'commissioning-site', 'Complete fence installation', 'Install rails, pickets, gates, and hardware after posts are secure.', 'Fencing', 'work', ['fence-posts']),
    task('cabinet-hardware', 68, 'commissioning-site', 'Install cabinet hardware and shoe', 'Install cabinet knobs, pulls, cabinet shoe, and related finish items.', 'Cabinets', 'work', ['deliver-cabinet-hardware', 'cabinet-install-complete']),
    task('hardwire-appliances', 69, 'commissioning-site', 'Hardwire fixed appliances', 'Complete required appliance wiring and verify equipment connections.', 'Electrical', 'work', ['install-appliances', 'energize-home']),
    task('prefinal-quality-items-complete', 69, 'commissioning-site', 'Complete pre-final quality items', 'Resolve the major and long-lead items identified during the pre-final inspection.', 'Construction Management', 'quality', ['prefinal-quality-inspection'], { critical: true, requiresEvidence: true }),
    task('final-interior-clean', 69, 'commissioning-site', 'Complete final interior clean', 'Perform the first full final clean of interior surfaces, fixtures, cabinets, and glass.', 'Cleaning', 'work', ['rough-interior-clean', 'install-appliances']),
    task('tile-punch', 70, 'commissioning-site', 'Complete tile punch and sealant', 'Correct marked grout or tile items and install transition and wet-area sealants.', 'Tile', 'quality', ['tile-and-backsplash-complete'], { requiresEvidence: true }),
    task('final-paint-start', 70, 'commissioning-site', 'Start final paint', 'Begin final paint corrections after drywall punch and primary finish work.', 'Painting', 'work', ['drywall-punch', 'prefinal-quality-items-complete']),
    task('finish-front-door', 70, 'commissioning-site', 'Finish front door', 'Apply the specified paint or stain after the final door assembly is installed.', 'Painting', 'work', ['complete-exterior-door-upgrades']),
    task('cabinet-punch', 71, 'commissioning-site', 'Complete cabinet punch', 'Adjust cabinet operation and correct finish, alignment, hardware, and shoe-moulding items.', 'Cabinets', 'quality', ['cabinet-hardware'], { requiresEvidence: true }),
    task('garage-door-opener', 71, 'commissioning-site', 'Install garage-door opener', 'Install and test the opener, controls, safety reversal, and travel with permanent power available.', 'Garage Door', 'work', ['install-garage-door', 'energize-home']),
    task('hvac-startup', 71, 'commissioning-site', 'Start and commission HVAC', 'Start, pressurize, test, and balance the HVAC system and verify heating and cooling operation.', 'HVAC', 'inspection', ['hvac-setout', 'energize-home'], { critical: true, requiresEvidence: true }),
    task('install-vent-hood', 71, 'commissioning-site', 'Install and connect vent hood', 'Install the hood, connect it to the planned duct, and complete adjacent backsplash interfaces.', 'HVAC', 'work', ['install-appliances', 'tile-and-backsplash-complete']),
    task('install-irrigation', 71, 'commissioning-site', 'Install irrigation system', 'Install and test the irrigation system after final grade and fence-post work; connect approved water and power.', 'Landscaping', 'work', ['final-grade-complete', 'fence-posts', 'energize-home']),
    task('exterior-paint-touchup', 71, 'commissioning-site', 'Complete exterior paint touch-up', 'Correct marked exterior paint defects after cladding and site work.', 'Painting', 'quality', ['exterior-cladding-complete'], { requiresEvidence: true }),
    task('final-paint-complete', 71, 'commissioning-site', 'Complete final paint', 'Complete interior and exterior paint corrections, trim coating, and finish caulking.', 'Painting', 'milestone', ['final-paint-start', 'finish-front-door'], { critical: true, requiresEvidence: true }),
    task('title-survey', 71, 'commissioning-site', 'Complete title survey', 'Verify the home, fence, and flatwork lie within the lot boundaries for title and mortgage documentation.', 'Surveying', 'inspection', ['flatwork-complete', 'fence-complete'], { critical: true, requiresEvidence: true }),
    task('install-mirrors', 72, 'commissioning-site', 'Install mirrors', 'Install mirrors, inspect for defects, and remove labels and adhesive residue.', 'Glass', 'work', ['measure-mirrors-shower-doors', 'final-paint-complete']),
    task('install-shower-doors', 72, 'commissioning-site', 'Install shower doors', 'Install and adjust shower enclosures after tile surrounds are complete.', 'Glass', 'work', ['measure-mirrors-shower-doors', 'tile-punch']),
    task('roof-final-punch', 72, 'commissioning-site', 'Complete roof final punch', 'Replace damaged shingles, remove temporary supports, and repair roof-access damage.', 'Roofing', 'quality', ['roof-masonry-interface-complete'], { requiresEvidence: true }),
    task('window-screens-and-adjustment', 72, 'commissioning-site', 'Install screens and adjust windows', 'Install screens and verify smooth, secure operation of every window after final paint.', 'Windows', 'quality', ['install-windows', 'final-paint-complete'], { requiresEvidence: true }),

    task('install-window-coverings', 73, 'final-quality', 'Install window coverings', 'Install and adjust the selected blinds or shutters after final paint and window adjustment.', 'Window Coverings', 'work', ['measure-window-coverings', 'window-screens-and-adjustment'], { conditions: when('windowCoverings', true) }),
    task('final-quality-inspection', 73, 'final-quality', 'Conduct final quality inspection', 'Inspect the completed home, create a trade-specific correction list, assign owners, and establish due dates.', 'Construction Management', 'quality', ['final-paint-complete', 'cabinet-punch', 'tile-punch'], { critical: true, requiresEvidence: true }),
    task('final-quality-followup-one', 74, 'final-quality', 'Follow up final quality items', 'Confirm trade acknowledgements and completion dates for every final quality item and escalate overdue work.', 'Construction Management', 'quality', ['final-quality-inspection'], { critical: true }),
    task('landscaping-complete', 74, 'final-quality', 'Complete landscaping', 'Install sod and selected landscape material after final grade and irrigation.', 'Landscaping', 'work', ['install-irrigation', 'final-grade-complete'], { requiresEvidence: true }),
    task('independent-final-inspection', 74, 'final-quality', 'Complete independent final inspection', 'Inspect all installed systems and finish components with utilities on and operable.', 'Inspections', 'inspection', ['hvac-startup', 'hardwire-appliances', 'plumbing-trim'], { critical: true, requiresEvidence: true }),
    task('final-quality-followup-two', 75, 'final-quality', 'Continue final quality corrections', 'Work the final correction list and verify completed repairs.', 'Construction Management', 'quality', ['final-quality-followup-one']),
    task('paint-touchup-one', 75, 'final-quality', 'Complete first paint touch-up', 'Correct paint items identified during the final quality inspection.', 'Painting', 'quality', ['final-quality-inspection'], { requiresEvidence: true }),
    task('install-carpet', 76, 'final-quality', 'Install carpet', 'Inspect subfloors, install carpet, and vacuum after dusty work is complete.', 'Flooring', 'work', ['final-interior-clean', 'final-quality-followup-two'], { critical: true }),
    task('carpet-install-milestone', 76, 'final-quality', 'Carpet installation complete', 'Record that carpet is installed, cleaned, and protected for final confirmation.', 'Flooring', 'milestone', ['install-carpet'], { requiresEvidence: true }),
    task('final-energy-test', 77, 'final-quality', 'Complete final energy-rating test', 'Perform final envelope and system testing, resolve failures, and retain the passing report needed for closing.', 'Energy Testing', 'inspection', ['hvac-startup', 'window-screens-and-adjustment', 'final-paint-complete'], { conditions: when('hersTesting', true), critical: true, requiresEvidence: true }),
    task('final-quality-items-complete', 77, 'final-quality', 'Complete final quality correction list', 'Verify all items from the final quality inspection are complete and ready for independent confirmation.', 'Construction Management', 'quality', ['final-quality-followup-two', 'paint-touchup-one'], { critical: true, requiresEvidence: true }),
    task('interior-clean-touchup-one', 77, 'final-quality', 'Complete first clean touch-up', 'Clean after final quality corrections and before confirmation inspection.', 'Cleaning', 'work', ['final-quality-items-complete']),
    task('condensate-drain-protection', 77, 'final-quality', 'Complete condensate drain protection', 'Install the specified erosion protection where the primary condensate drain exits the slab or wall.', 'HVAC', 'work', ['hvac-startup', 'landscaping-complete']),
    task('independent-quality-confirmation', 78, 'final-quality', 'Complete independent quality confirmation', 'Confirm the home is complete, functional, and ready for the buyer walk.', 'Quality Assurance', 'inspection', ['final-quality-items-complete', 'interior-clean-touchup-one'], { critical: true, requiresEvidence: true }),
    task('home-complete-confirmation', 78, 'final-quality', 'Confirm home complete', 'A qualified warranty or quality reviewer confirms the home is ready for move-in.', 'Quality Assurance', 'quality', ['independent-quality-confirmation'], { critical: true, requiresEvidence: true }),
    task('city-final-inspection', 78, 'final-quality', 'Pass jurisdiction final inspection', 'Schedule and pass the jurisdiction final inspection with all utilities and systems operational.', 'Inspections', 'inspection', ['independent-final-inspection'], { critical: true, requiresEvidence: true }),
    task('pressure-clean-exterior', 78, 'final-quality', 'Pressure clean exterior surfaces', 'Wash flatwork, garage, and porches after landscape work is complete.', 'Cleaning', 'work', ['landscaping-complete']),
    task('record-final-completion', 78, 'final-quality', 'Record final completion', 'Record that required components are installed and the home has reached final confirmation readiness.', 'Construction Management', 'record', ['home-complete-confirmation'], { critical: true, requiresEvidence: true }),
    task('confirmation-repairs-day-one', 79, 'final-quality', 'Complete confirmation repairs day one', 'Begin resolving items found during independent confirmation.', 'Construction Management', 'quality', ['independent-quality-confirmation']),
    task('certificate-of-occupancy', 79, 'final-quality', 'Obtain certificate of occupancy', 'Obtain occupancy authorization after the jurisdiction final inspection is complete.', 'Inspections', 'milestone', ['city-final-inspection'], { critical: true, requiresEvidence: true }),
    task('confirmation-repairs-day-two', 80, 'final-quality', 'Complete confirmation repairs day two', 'Continue and verify independent-confirmation corrections.', 'Construction Management', 'quality', ['confirmation-repairs-day-one']),
    task('confirmation-repairs-day-three', 81, 'final-quality', 'Complete confirmation repairs day three', 'Continue independent-confirmation corrections and prepare for final cleanup.', 'Construction Management', 'quality', ['confirmation-repairs-day-two']),
    task('site-clean-four', 81, 'final-quality', 'Complete pre-orientation exterior clean', 'Clean the home exterior and site before the buyer orientation.', 'Site Services', 'work', ['pressure-clean-exterior', 'confirmation-repairs-day-three']),
    task('confirmation-repairs-complete', 82, 'final-quality', 'Complete confirmation repair list', 'Verify the independent-confirmation list is fully complete.', 'Construction Management', 'quality', ['confirmation-repairs-day-three'], { critical: true, requiresEvidence: true }),
    task('interior-clean-touchup-two', 82, 'final-quality', 'Complete pre-orientation interior clean', 'Perform the next-to-last interior clean before the buyer orientation.', 'Cleaning', 'work', ['confirmation-repairs-complete']),

    task('buyer-preclosing-orientation', 83, 'buyer-handoff', 'Conduct buyer pre-closing orientation', 'Walk the home with the buyer, explain operation and maintenance, demonstrate systems, and record buyer-identified items.', 'Customer Care', 'customer', ['certificate-of-occupancy', 'confirmation-repairs-complete', 'interior-clean-touchup-two'], { critical: true, requiresEvidence: true }),
    task('buyer-list-day-one', 84, 'buyer-handoff', 'Complete buyer-list work day one', 'Begin correcting and documenting items identified during buyer orientation.', 'Construction Management', 'quality', ['buyer-preclosing-orientation']),
    task('buyer-list-day-two', 85, 'buyer-handoff', 'Complete buyer-list work day two', 'Continue buyer-orientation corrections and verify trade completion.', 'Construction Management', 'quality', ['buyer-list-day-one']),
    task('buyer-list-day-three', 86, 'buyer-handoff', 'Complete buyer-list work day three', 'Continue buyer-orientation corrections and prepare final paint areas.', 'Construction Management', 'quality', ['buyer-list-day-two']),
    task('paint-touchup-two', 86, 'buyer-handoff', 'Complete final paint touch-up', 'Complete paint corrections resulting from the buyer orientation and repair work.', 'Painting', 'quality', ['buyer-list-day-three'], { requiresEvidence: true }),
    task('buyer-list-day-four', 87, 'buyer-handoff', 'Complete buyer-list work day four', 'Complete and verify all remaining buyer-orientation items.', 'Construction Management', 'quality', ['buyer-list-day-three', 'paint-touchup-two'], { critical: true, requiresEvidence: true }),
    task('interior-clean-touchup-three', 87, 'buyer-handoff', 'Complete last interior clean', 'Perform the final clean after all buyer-list work is finished.', 'Cleaning', 'work', ['buyer-list-day-four']),
    task('buyer-completion-walk', 88, 'buyer-handoff', 'Conduct buyer completion walk', 'Walk the home with the buyer and confirm all documented buyer items are complete.', 'Customer Care', 'customer', ['buyer-list-day-four', 'interior-clean-touchup-three'], { critical: true, requiresEvidence: true }),
    task('closing', 89, 'buyer-handoff', 'Close and hand over home', 'Complete closing, deliver keys and final documents, and transfer the home to the buyer.', 'Customer Care', 'milestone', ['buyer-completion-walk', 'certificate-of-occupancy'], { critical: true, requiresEvidence: true }),
  ],
};

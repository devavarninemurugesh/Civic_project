import dotenv from 'dotenv';
import bcrypt from 'bcryptjs';
import {
  ComplaintCategory,
  ComplaintStatus,
  NotificationType,
  Priority,
  PrismaClient,
  Role,
} from '@prisma/client';

dotenv.config();

const prisma = new PrismaClient();

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

function hoursAgo(hours: number): Date {
  return new Date(Date.now() - hours * HOUR_MS);
}

function hoursFromNow(hours: number): Date {
  return new Date(Date.now() + hours * HOUR_MS);
}

async function main() {
  const adminPassword = process.env.SEED_ADMIN_PASSWORD || 'Admin@1234';
  const workerPassword = process.env.SEED_WORKER_PASSWORD || 'Worker@1234';
  const citizenPassword = process.env.SEED_CITIZEN_PASSWORD || 'Citizen@1234';

  const [adminHash, workerHash, citizenHash] = await Promise.all([
    bcrypt.hash(adminPassword, 12),
    bcrypt.hash(workerPassword, 12),
    bcrypt.hash(citizenPassword, 12),
  ]);

  const admin = await prisma.user.upsert({
    where: { email: 'admin@civicfix.local' },
    update: {},
    create: {
      email: 'admin@civicfix.local',
      passwordHash: adminHash,
      name: 'Neha Krishnan',
      phone: '+91 98400 10001',
      role: Role.ADMIN,
      department: 'Municipal Operations',
      area: 'Central Zone',
      isActive: true,
    },
  });

  const workersData = [
    {
      email: 'ravi.worker@civicfix.local',
      name: 'Ravi Shankar',
      phone: '+91 98400 20001',
      department: 'Roads & Drainage',
      area: 'Gandhipuram',
    },
    {
      email: 'meena.worker@civicfix.local',
      name: 'Meena Sundaram',
      phone: '+91 98400 20002',
      department: 'Water & Sanitation',
      area: 'RS Puram',
    },
    {
      email: 'arjun.worker@civicfix.local',
      name: 'Arjun Nair',
      phone: '+91 98400 20003',
      department: 'Electrical & Parks',
      area: 'Peelamedu',
    },
  ];

  const workers = [];
  for (const w of workersData) {
    const worker = await prisma.user.upsert({
      where: { email: w.email },
      update: {},
      create: {
        email: w.email,
        passwordHash: workerHash,
        name: w.name,
        phone: w.phone,
        role: Role.WORKER,
        department: w.department,
        area: w.area,
        isActive: true,
      },
    });
    workers.push(worker);
  }

  const citizensData = [
    {
      email: 'ananya.citizen@civicfix.local',
      name: 'Ananya Rao',
      phone: '+91 98400 30001',
      area: 'Gandhipuram',
    },
    {
      email: 'karthik.citizen@civicfix.local',
      name: 'Karthik Vel',
      phone: '+91 98400 30002',
      area: 'RS Puram',
    },
    {
      email: 'priya.citizen@civicfix.local',
      name: 'Priya Menon',
      phone: '+91 98400 30003',
      area: 'Peelamedu',
    },
  ];

  const citizens = [];
  for (const c of citizensData) {
    const citizen = await prisma.user.upsert({
      where: { email: c.email },
      update: {},
      create: {
        email: c.email,
        passwordHash: citizenHash,
        name: c.name,
        phone: c.phone,
        role: Role.CITIZEN,
        area: c.area,
        isActive: true,
      },
    });
    citizens.push(citizen);
  }

  const seedComplaints = [
    {
      trackingCode: 'CF-2026-0001',
      title: 'Deep pothole near Cross Cut Road signal',
      description:
        'A wide pothole about 15cm deep has formed in the left lane near the bus stop, causing two-wheelers to swerve abruptly during peak traffic.',
      category: ComplaintCategory.ROADS,
      area: 'Gandhipuram',
      address: 'Cross Cut Road Junction, Ward 42',
      latitude: 11.0168,
      longitude: 76.9674,
      status: ComplaintStatus.SUBMITTED,
      priority: null,
      citizenId: citizens[0].id,
      assignedWorkerId: null,
      createdAt: hoursAgo(6),
      history: [
        {
          changedById: citizens[0].id,
          fromStatus: null,
          toStatus: ComplaintStatus.SUBMITTED,
          note: 'Complaint submitted by citizen.',
          createdAt: hoursAgo(6),
        },
      ],
    },
    {
      trackingCode: 'CF-2026-0002',
      title: 'Streetlight outage along 7th Street park wall',
      description:
        'Four consecutive LED streetlights along the northern boundary wall have been off for three nights, leaving the footpath dark.',
      category: ComplaintCategory.ELECTRICITY,
      area: 'Peelamedu',
      address: '7th Street, Hopes College, Ward 38',
      latitude: 11.0283,
      longitude: 77.0124,
      status: ComplaintStatus.VERIFIED,
      priority: Priority.MEDIUM,
      citizenId: citizens[2].id,
      assignedWorkerId: null,
      verifiedAt: hoursAgo(10),
      dueAt: hoursFromNow(62),
      createdAt: hoursAgo(18),
      history: [
        {
          changedById: citizens[2].id,
          fromStatus: null,
          toStatus: ComplaintStatus.SUBMITTED,
          note: 'Reported dark stretch near park.',
          createdAt: hoursAgo(18),
        },
        {
          changedById: admin.id,
          fromStatus: ComplaintStatus.SUBMITTED,
          toStatus: ComplaintStatus.VERIFIED,
          note: 'Verified via ward supervisor inspection. Priority set to Medium (72h SLA).',
          createdAt: hoursAgo(10),
        },
      ],
    },
    {
      trackingCode: 'CF-2026-0003',
      title: 'Burst drinking water pipeline flooding lane',
      description:
        'Main supply line valve is leaking heavily since early morning, flooding the entrance of six residential buildings and wasting clean water.',
      category: ComplaintCategory.WATER,
      area: 'RS Puram',
      address: 'West Sambandam Road, Ward 24',
      latitude: 11.0086,
      longitude: 76.9512,
      status: ComplaintStatus.IN_PROGRESS,
      priority: Priority.HIGH,
      citizenId: citizens[1].id,
      assignedWorkerId: workers[1].id,
      verifiedAt: hoursAgo(30),
      dueAt: hoursAgo(6), // Intentionally overdue open complaint for testing alerts & analytics
      createdAt: hoursAgo(34),
      history: [
        {
          changedById: citizens[1].id,
          fromStatus: null,
          toStatus: ComplaintStatus.SUBMITTED,
          note: 'Water gushing out of underground joint.',
          createdAt: hoursAgo(34),
        },
        {
          changedById: admin.id,
          fromStatus: ComplaintStatus.SUBMITTED,
          toStatus: ComplaintStatus.VERIFIED,
          note: 'Urgent water loss verified. High priority (24h SLA).',
          createdAt: hoursAgo(30),
        },
        {
          changedById: admin.id,
          fromStatus: ComplaintStatus.VERIFIED,
          toStatus: ComplaintStatus.ASSIGNED,
          note: 'Assigned to Water & Sanitation team.',
          assignedToId: workers[1].id,
          createdAt: hoursAgo(28),
        },
        {
          changedById: workers[1].id,
          fromStatus: ComplaintStatus.ASSIGNED,
          toStatus: ComplaintStatus.IN_PROGRESS,
          note: 'Shutoff valve isolated; excavation crew replacing damaged coupling.',
          createdAt: hoursAgo(16),
        },
      ],
    },
    {
      trackingCode: 'CF-2026-0004',
      title: 'Overflowing stormwater drain after rain',
      description:
        'Silt and plastic debris have completely blocked the roadside grate, causing foul water stagnation near the school gate.',
      category: ComplaintCategory.DRAINAGE,
      area: 'Gandhipuram',
      address: 'Dr. Nanjappa Road, Ward 42',
      latitude: 11.0132,
      longitude: 76.9698,
      status: ComplaintStatus.ASSIGNED,
      priority: Priority.HIGH,
      citizenId: citizens[0].id,
      assignedWorkerId: workers[0].id,
      verifiedAt: hoursAgo(12),
      dueAt: hoursFromNow(12),
      createdAt: hoursAgo(15),
      history: [
        {
          changedById: citizens[0].id,
          fromStatus: null,
          toStatus: ComplaintStatus.SUBMITTED,
          note: 'Drain blocked right beside primary school entry.',
          createdAt: hoursAgo(15),
        },
        {
          changedById: admin.id,
          fromStatus: ComplaintStatus.SUBMITTED,
          toStatus: ComplaintStatus.VERIFIED,
          note: 'Confirmed blockage; marked High priority.',
          createdAt: hoursAgo(12),
        },
        {
          changedById: admin.id,
          fromStatus: ComplaintStatus.VERIFIED,
          toStatus: ComplaintStatus.ASSIGNED,
          note: 'Dispatched desilting unit.',
          assignedToId: workers[0].id,
          createdAt: hoursAgo(11),
        },
      ],
    },
    {
      trackingCode: 'CF-2026-0005',
      title: 'Uncollected garbage dump beside market shed',
      description:
        'Waste bins have not been cleared for four days, creating severe odor and stray animal hazards around the vegetable stalls.',
      category: ComplaintCategory.SANITATION,
      area: 'RS Puram',
      address: 'DB Road Market Lane, Ward 25',
      latitude: 11.0061,
      longitude: 76.9539,
      status: ComplaintStatus.RESOLVED,
      priority: Priority.MEDIUM,
      citizenId: citizens[1].id,
      assignedWorkerId: workers[1].id,
      verifiedAt: hoursAgo(60),
      dueAt: hoursFromNow(12),
      resolvedAt: hoursAgo(18),
      createdAt: hoursAgo(66),
      history: [
        {
          changedById: citizens[1].id,
          fromStatus: null,
          toStatus: ComplaintStatus.SUBMITTED,
          note: 'Overflowing bins near market shed.',
          createdAt: hoursAgo(66),
        },
        {
          changedById: admin.id,
          fromStatus: ComplaintStatus.SUBMITTED,
          toStatus: ComplaintStatus.VERIFIED,
          note: 'Verified with sanitation inspector.',
          createdAt: hoursAgo(60),
        },
        {
          changedById: admin.id,
          fromStatus: ComplaintStatus.VERIFIED,
          toStatus: ComplaintStatus.ASSIGNED,
          note: 'Assigned to Meena Sundaram.',
          assignedToId: workers[1].id,
          createdAt: hoursAgo(58),
        },
        {
          changedById: workers[1].id,
          fromStatus: ComplaintStatus.ASSIGNED,
          toStatus: ComplaintStatus.IN_PROGRESS,
          note: 'Compactor vehicle arrived on site.',
          createdAt: hoursAgo(22),
        },
        {
          changedById: workers[1].id,
          fromStatus: ComplaintStatus.IN_PROGRESS,
          toStatus: ComplaintStatus.RESOLVED,
          note: 'All waste cleared and area disinfected.',
          createdAt: hoursAgo(18),
        },
      ],
    },
    {
      trackingCode: 'CF-2026-0006',
      title: 'Broken swing and loose bolt in children park',
      description:
        'One of the swings in the toddler play area has a snapped chain link and sharp exposed metal edge.',
      category: ComplaintCategory.PARKS,
      area: 'Peelamedu',
      address: 'Bharathi Park, Ward 39',
      latitude: 11.0241,
      longitude: 77.0018,
      status: ComplaintStatus.CLOSED,
      priority: Priority.LOW,
      citizenId: citizens[2].id,
      assignedWorkerId: workers[2].id,
      verifiedAt: new Date(Date.now() - 10 * DAY_MS),
      dueAt: new Date(Date.now() - 3 * DAY_MS),
      resolvedAt: new Date(Date.now() - 5 * DAY_MS),
      closedAt: new Date(Date.now() - 4 * DAY_MS),
      createdAt: new Date(Date.now() - 11 * DAY_MS),
      history: [
        {
          changedById: citizens[2].id,
          fromStatus: null,
          toStatus: ComplaintStatus.SUBMITTED,
          note: 'Unsafe swing chain in toddler zone.',
          createdAt: new Date(Date.now() - 11 * DAY_MS),
        },
        {
          changedById: admin.id,
          fromStatus: ComplaintStatus.SUBMITTED,
          toStatus: ComplaintStatus.VERIFIED,
          note: 'Verified. Low priority (7d SLA).',
          createdAt: new Date(Date.now() - 10 * DAY_MS),
        },
        {
          changedById: admin.id,
          fromStatus: ComplaintStatus.VERIFIED,
          toStatus: ComplaintStatus.ASSIGNED,
          note: 'Assigned to Arjun Nair.',
          assignedToId: workers[2].id,
          createdAt: new Date(Date.now() - 9 * DAY_MS),
        },
        {
          changedById: workers[2].id,
          fromStatus: ComplaintStatus.ASSIGNED,
          toStatus: ComplaintStatus.IN_PROGRESS,
          note: 'Replacement chain and safety bolts ordered and installing.',
          createdAt: new Date(Date.now() - 6 * DAY_MS),
        },
        {
          changedById: workers[2].id,
          fromStatus: ComplaintStatus.IN_PROGRESS,
          toStatus: ComplaintStatus.RESOLVED,
          note: 'Swing repaired and load-tested.',
          createdAt: new Date(Date.now() - 5 * DAY_MS),
        },
        {
          changedById: citizens[2].id,
          fromStatus: ComplaintStatus.RESOLVED,
          toStatus: ComplaintStatus.CLOSED,
          note: 'Confirmed fixed safely.',
          createdAt: new Date(Date.now() - 4 * DAY_MS),
        },
      ],
    },
    {
      trackingCode: 'CF-2026-0007',
      title: 'Exposed live cable near community hall gate',
      description:
        'Junction box cover is missing and damaged insulation is visible right next to the public notice board.',
      category: ComplaintCategory.PUBLIC_SAFETY,
      area: 'Gandhipuram',
      address: '100 Feet Road Service Lane, Ward 41',
      latitude: 11.0189,
      longitude: 76.9619,
      status: ComplaintStatus.REOPENED,
      priority: Priority.HIGH,
      citizenId: citizens[0].id,
      assignedWorkerId: workers[2].id,
      verifiedAt: hoursAgo(80),
      reopenedAt: hoursAgo(8),
      reopenCount: 1,
      reopenReason: 'Temporary tape peeled off after rain; metal cover still missing.',
      dueAt: hoursFromNow(16),
      createdAt: hoursAgo(84),
      history: [
        {
          changedById: citizens[0].id,
          fromStatus: null,
          toStatus: ComplaintStatus.SUBMITTED,
          note: 'Exposed wire hazard.',
          createdAt: hoursAgo(84),
        },
        {
          changedById: admin.id,
          fromStatus: ComplaintStatus.SUBMITTED,
          toStatus: ComplaintStatus.VERIFIED,
          note: 'Critical safety issue verified.',
          createdAt: hoursAgo(80),
        },
        {
          changedById: admin.id,
          fromStatus: ComplaintStatus.VERIFIED,
          toStatus: ComplaintStatus.ASSIGNED,
          note: 'Assigned to electrical team.',
          assignedToId: workers[2].id,
          createdAt: hoursAgo(78),
        },
        {
          changedById: workers[2].id,
          fromStatus: ComplaintStatus.ASSIGNED,
          toStatus: ComplaintStatus.IN_PROGRESS,
          note: 'Inspected junction box.',
          createdAt: hoursAgo(62),
        },
        {
          changedById: workers[2].id,
          fromStatus: ComplaintStatus.IN_PROGRESS,
          toStatus: ComplaintStatus.RESOLVED,
          note: 'Taped wiring temporarily pending lid supply.',
          createdAt: hoursAgo(50),
        },
        {
          changedById: citizens[0].id,
          fromStatus: ComplaintStatus.RESOLVED,
          toStatus: ComplaintStatus.REOPENED,
          note: 'Temporary tape peeled off after rain; metal cover still missing.',
          createdAt: hoursAgo(8),
        },
      ],
    },
    {
      trackingCode: 'CF-2026-0008',
      title: 'Private banner request on residential pole',
      description: 'Requesting municipal permission to hang a private coaching advertisement banner.',
      category: ComplaintCategory.OTHER,
      area: 'Saibaba Colony',
      address: 'NSR Road, Ward 19',
      latitude: 11.0235,
      longitude: 76.9426,
      status: ComplaintStatus.REJECTED,
      priority: null,
      citizenId: citizens[1].id,
      assignedWorkerId: null,
      rejectedReason: 'Out of scope for civic issue resolution. Contact the Revenue & Signage desk.',
      createdAt: hoursAgo(96),
      history: [
        {
          changedById: citizens[1].id,
          fromStatus: null,
          toStatus: ComplaintStatus.SUBMITTED,
          note: 'Submitted inquiry.',
          createdAt: hoursAgo(96),
        },
        {
          changedById: admin.id,
          fromStatus: ComplaintStatus.SUBMITTED,
          toStatus: ComplaintStatus.REJECTED,
          note: 'Out of scope for civic issue resolution. Contact the Revenue & Signage desk.',
          createdAt: hoursAgo(90),
        },
      ],
    },
  ];

  for (const item of seedComplaints) {
    const existing = await prisma.complaint.findUnique({
      where: { trackingCode: item.trackingCode },
      select: { id: true },
    });

    if (existing) {
      continue;
    }

    const { history, ...complaintData } = item;

    const created = await prisma.complaint.create({
      data: {
        ...complaintData,
        statusHistory: {
          create: history,
        },
      },
    });

    if (item.trackingCode === 'CF-2026-0003') {
      await prisma.notification.create({
        data: {
          userId: admin.id,
          complaintId: created.id,
          type: NotificationType.OVERDUE,
          title: 'Overdue Complaint: CF-2026-0003',
          message: 'Burst drinking water pipeline flooding lane has passed its 24h SLA deadline.',
          isRead: false,
        },
      });
      await prisma.complaint.update({
        where: { id: created.id },
        data: { overdueAlertSentAt: hoursAgo(5) },
      });
    }

    if (item.trackingCode === 'CF-2026-0004') {
      await prisma.notification.create({
        data: {
          userId: workers[0].id,
          complaintId: created.id,
          type: NotificationType.ASSIGNMENT,
          title: 'New Task Assigned: CF-2026-0004',
          message: 'You have been assigned: Overflowing stormwater drain after rain (High priority).',
          isRead: false,
        },
      });
    }

    if (item.trackingCode === 'CF-2026-0005') {
      await prisma.notification.create({
        data: {
          userId: citizens[1].id,
          complaintId: created.id,
          type: NotificationType.STATUS_CHANGE,
          title: 'Issue Resolved: CF-2026-0005',
          message:
            'Your complaint has been marked resolved. Please confirm closure or reopen within 7 days.',
          isRead: false,
        },
      });
    }
  }

  console.log('CivicFix seed completed successfully:');
  console.log('  Admin:    admin@civicfix.local');
  console.log('  Workers:  ravi.worker@civicfix.local, meena.worker@civicfix.local, arjun.worker@civicfix.local');
  console.log('  Citizens: ananya.citizen@civicfix.local, karthik.citizen@civicfix.local, priya.citizen@civicfix.local');
  console.log('  Complaints seeded: up to 8 realistic records');
}

main()
  .catch((err) => {
    console.error('Seed error:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

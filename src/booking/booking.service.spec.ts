import { BadRequestException, NotFoundException } from '@nestjs/common'
import { BookingService } from './booking.service'
import type { BookingPassenger, BookingSegment } from './booking-request'

jest.mock('@/prisma.service', () => ({ PrismaService: class {} }), { virtual: true })
jest.mock('@/user/user.service', () => ({ UserService: class {} }), { virtual: true })

const outbound: BookingSegment = { flightNumber: '100', date: '2030-04-04' }
const inbound: BookingSegment = { flightNumber: '101', date: '2030-04-05' }
const alex: BookingPassenger = {
	firstname: 'Alex',
	lastname: 'Example',
	email: 'alex@example.test',
	phone: '5550100',
	passportnumber: 'TEST00001',
	passportcountry: 'Fixture',
	cabintypeid: 1
}
const blair: BookingPassenger = {
	...alex,
	firstname: 'Blair',
	email: 'blair@example.test',
	passportnumber: 'TEST00002'
}

describe('BookingService segment dates', () => {
	const createService = () => {
		const findSchedule = jest.fn(async ({ where }: { where: { flightnumber: string; date: Date } }) => {
			if (where.flightnumber === '100' && where.date.toISOString() === '2030-04-04T00:00:00.000Z') return { id: 10 }
			if (where.flightnumber === '101' && where.date.toISOString() === '2030-04-05T00:00:00.000Z') return { id: 11 }
			return null
		})
		const createTickets = jest.fn(async ({ data }: { data: Array<{ scheduleid: number; bookingreference: string }> }) => ({ count: data.length }))
		const prisma = {
			schedules: { findFirst: findSchedule },
			tickets: {
				findFirst: jest.fn().mockResolvedValue(null),
				createMany: createTickets,
				findMany: jest.fn().mockResolvedValue([])
			},
			countries: { findFirst: jest.fn().mockResolvedValue({ id: 1 }) }
		}
		const users = { getUserByEmail: jest.fn().mockResolvedValue({ id: 1 }) }
		const service = new BookingService(
			prisma as unknown as ConstructorParameters<typeof BookingService>[0],
			users as unknown as ConstructorParameters<typeof BookingService>[1]
		)
		return { service, findSchedule, createTickets }
	}

	it('issues one ticket per passenger and segment under one booking reference', async () => {
		const { service, findSchedule, createTickets } = createService()
		const result = await service.confirmPayment({
			passengers: [alex, blair],
			segments: [outbound, inbound],
			paymentMethod: 'cash'
		})
		expect(result.ticketsIssued).toBe(4)
		expect(findSchedule.mock.calls.map(([args]) => args.where.date.toISOString().slice(0, 10)))
			.toEqual(['2030-04-04', '2030-04-05', '2030-04-04', '2030-04-05'])
		const rows = createTickets.mock.calls[0][0].data
		expect(rows.map(row => row.scheduleid)).toEqual([10, 11, 10, 11])
		expect(rows.every(row => row.bookingreference === result.bookingReference)).toBe(true)
	})

	it('rejects a missing return schedule before inserting tickets', async () => {
		const { service, createTickets } = createService()
		await expect(service.confirmPayment({
			passengers: [alex],
			segments: [outbound, { ...inbound, date: outbound.date }],
			paymentMethod: 'cash'
		})).rejects.toBeInstanceOf(NotFoundException)
		expect(createTickets).not.toHaveBeenCalled()
	})

	it('rejects an impossible date and an ambiguous old two-leg request', async () => {
		const { service, findSchedule, createTickets } = createService()
		await expect(service.confirmPayment({
			passengers: [alex],
			segments: [{ ...outbound, date: '2030-02-31' }],
			paymentMethod: 'cash'
		})).rejects.toBeInstanceOf(BadRequestException)
		await expect(service.confirmPayment({
			passengers: [{ ...alex, flightNumbers: '100-101', date: outbound.date }],
			paymentMethod: 'cash'
		})).rejects.toBeInstanceOf(BadRequestException)
		expect(findSchedule).not.toHaveBeenCalled()
		expect(createTickets).not.toHaveBeenCalled()
	})

	it('keeps old single-flight requests usable during rollout', async () => {
		const { service } = createService()
		await expect(service.confirmPayment({
			passengers: [{ ...alex, flightNumbers: '100', date: outbound.date }],
			paymentMethod: 'cash'
		})).resolves.toMatchObject({ ticketsIssued: 1 })
	})
})

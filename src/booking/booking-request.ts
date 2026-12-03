import { BadRequestException } from '@nestjs/common'

export interface BookingSegment {
	flightNumber: string
	date: string
}

export interface BookingPassenger {
	firstname: string
	lastname: string
	email: string
	phone: string
	passportnumber: string
	passportcountry: string
	cabintypeid: number
	// Temporary compatibility for single-leg requests from the old UI.
	flightNumbers?: string
	date?: string
}

export interface BookingRequest {
	passengers: BookingPassenger[]
	segments?: BookingSegment[]
	paymentMethod: 'credit_card' | 'cash' | 'voucher'
}

export function parseBookingSegments(value: unknown): BookingSegment[] {
	if (!Array.isArray(value) || value.length < 1 || value.length > 2) {
		throw new BadRequestException('Provide one date for each selected flight.')
	}

	const segments = value.map((segment: Partial<BookingSegment> | null) => {
		const number = segment?.flightNumber
		const date = segment?.date
		if (
			typeof number !== 'string' || !number.trim() || number.length > 32 ||
			typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)
		) {
			throw new BadRequestException('Each segment requires a flight number and date (YYYY-MM-DD).')
		}

		const parsed = new Date(`${date}T00:00:00.000Z`)
		if (!Number.isFinite(parsed.valueOf()) || parsed.toISOString().slice(0, 10) !== date) {
			throw new BadRequestException('The flight date is not a valid calendar day.')
		}
		return { flightNumber: number.trim(), date }
	})

	if (segments.length === 2 && segments[1].date < segments[0].date) {
		throw new BadRequestException('The return flight cannot be before the outbound flight.')
	}

	if (new Set(segments.map(segment => JSON.stringify(segment))).size !== segments.length) {
		throw new BadRequestException('Select two distinct flights for a return trip.')
	}
	return segments
}

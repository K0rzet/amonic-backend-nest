import {
	Body,
	Controller,
	Get,
	NotFoundException,
	Param,
	Post
} from '@nestjs/common'
import { BookingService } from './booking.service'
import type { BookingRequest } from './booking-request'
import { Auth } from '@/auth/decorators/auth.decorator'

@Controller('bookings')
export class BookingController {
	constructor(private readonly bookingService: BookingService) {}

	@Get(':bookingReference/details')
	async getBookingDetails(@Param('bookingReference') bookingReference: string) {
		const bookingDetails =
			await this.bookingService.getBookingDetails(bookingReference)

		if (!bookingDetails || bookingDetails.length === 0) {
			throw new NotFoundException(
				'No booking found or all flights are within 24 hours.'
			)
		}

		return bookingDetails
	}

	@Post('confirm-payment')
	@Auth(['User', 'Administrator'])
	async confirmPayment(@Body() paymentData: BookingRequest) {
		return this.bookingService.confirmPayment(paymentData)
	}
}

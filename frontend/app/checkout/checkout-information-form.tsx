"use client";

import { useState, type FormEvent } from "react";

import {
  validateCheckoutInformation,
  type CheckoutInformationErrors,
} from "@/lib/checkout.mts";
import { updateCheckoutInformation, useCheckoutInformation } from "./checkout-information-store";

type InformationField = keyof CheckoutInformationErrors;

function FieldError({ field, errors }: { field: InformationField; errors: CheckoutInformationErrors }) {
  return errors[field] ? <span className="storefront-checkout-field__error">{errors[field]}</span> : null;
}

export default function CheckoutInformationForm() {
  const { information, ready } = useCheckoutInformation();
  const [errors, setErrors] = useState<CheckoutInformationErrors>({});
  const [saved, setSaved] = useState(false);

  function updateField<Field extends InformationField>(field: Field, value: string) {
    updateCheckoutInformation({ [field]: value });
    setErrors((current) => {
      const next = { ...current };
      delete next[field];
      return next;
    });
    setSaved(false);
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const result = validateCheckoutInformation(information);
    if (!result.success) {
      setErrors(result.errors);
      setSaved(false);
      return;
    }
    setErrors({});
    setSaved(true);
  }

  if (!ready) {
    return <div className="storefront-checkout-form-state" role="status">Restoring your information…</div>;
  }

  return (
    <form className="storefront-checkout-form" noValidate onSubmit={handleSubmit}>
      <section className="storefront-checkout-section" aria-labelledby="checkout-contact-title">
        <div className="storefront-checkout-section__heading">
          <span>01</span>
          <div>
            <p className="storefront-eyebrow">Your details</p>
            <h2 id="checkout-contact-title">Contact information</h2>
          </div>
        </div>

        <div className="storefront-checkout-fields">
          <label className="storefront-checkout-field storefront-checkout-field--wide" htmlFor="checkout-full-name">
            Full name <span aria-hidden="true">*</span>
            <input
              autoComplete="name"
              id="checkout-full-name"
              maxLength={120}
              onChange={(event) => updateField("fullName", event.target.value)}
              required
              value={information.fullName}
            />
            <FieldError field="fullName" errors={errors} />
          </label>

          <label className="storefront-checkout-field" htmlFor="checkout-email">
            Email address <span aria-hidden="true">*</span>
            <input
              autoComplete="email"
              id="checkout-email"
              maxLength={254}
              onChange={(event) => updateField("email", event.target.value)}
              required
              type="email"
              value={information.email}
            />
            <FieldError field="email" errors={errors} />
          </label>

          <label className="storefront-checkout-field" htmlFor="checkout-phone">
            Phone number <span aria-hidden="true">*</span>
            <input
              autoComplete="tel"
              id="checkout-phone"
              inputMode="tel"
              maxLength={25}
              onChange={(event) => updateField("phone", event.target.value)}
              placeholder="Include country code if available"
              required
              type="tel"
              value={information.phone}
            />
            <FieldError field="phone" errors={errors} />
          </label>
        </div>
      </section>

      <section className="storefront-checkout-section" aria-labelledby="checkout-delivery-title">
        <div className="storefront-checkout-section__heading">
          <span>02</span>
          <div>
            <p className="storefront-eyebrow">Where to send it</p>
            <h2 id="checkout-delivery-title">Delivery address</h2>
          </div>
        </div>

        <div className="storefront-checkout-fields">
          <label className="storefront-checkout-field" htmlFor="checkout-country">
            Country or region <span aria-hidden="true">*</span>
            <input
              autoComplete="country-name"
              id="checkout-country"
              maxLength={100}
              onChange={(event) => updateField("country", event.target.value)}
              required
              value={information.country}
            />
            <FieldError field="country" errors={errors} />
          </label>

          <label className="storefront-checkout-field" htmlFor="checkout-state-province">
            State or province <span aria-hidden="true">*</span>
            <input
              autoComplete="address-level1"
              id="checkout-state-province"
              maxLength={100}
              onChange={(event) => updateField("stateProvince", event.target.value)}
              required
              value={information.stateProvince}
            />
            <FieldError field="stateProvince" errors={errors} />
          </label>

          <label className="storefront-checkout-field" htmlFor="checkout-city">
            City <span aria-hidden="true">*</span>
            <input
              autoComplete="address-level2"
              id="checkout-city"
              maxLength={100}
              onChange={(event) => updateField("city", event.target.value)}
              required
              value={information.city}
            />
            <FieldError field="city" errors={errors} />
          </label>

          <label className="storefront-checkout-field storefront-checkout-field--wide" htmlFor="checkout-street-address">
            Street address <span aria-hidden="true">*</span>
            <textarea
              autoComplete="street-address"
              id="checkout-street-address"
              maxLength={250}
              onChange={(event) => updateField("streetAddress", event.target.value)}
              required
              rows={2}
              value={information.streetAddress}
            />
            <FieldError field="streetAddress" errors={errors} />
          </label>

          <label className="storefront-checkout-field" htmlFor="checkout-postal-code">
            Postal code <span className="storefront-checkout-field__optional">Optional</span>
            <input
              autoComplete="postal-code"
              id="checkout-postal-code"
              maxLength={32}
              onChange={(event) => updateField("postalCode", event.target.value)}
              value={information.postalCode}
            />
            <FieldError field="postalCode" errors={errors} />
          </label>

          <label className="storefront-checkout-field storefront-checkout-field--wide" htmlFor="checkout-instructions">
            Delivery instructions <span className="storefront-checkout-field__optional">Optional</span>
            <textarea
              id="checkout-instructions"
              maxLength={500}
              onChange={(event) => updateField("deliveryInstructions", event.target.value)}
              placeholder="Anything the delivery team should know?"
              rows={3}
              value={information.deliveryInstructions}
            />
            <FieldError field="deliveryInstructions" errors={errors} />
          </label>
        </div>
      </section>

      <div className="storefront-checkout-form__actions">
        <p>Saved automatically for this session.</p>
        <button className="storefront-button" type="submit">
          Save information <span aria-hidden="true">↗</span>
        </button>
      </div>
      {saved ? (
        <p className="storefront-checkout-success" role="status">
          Your details are saved for this session and ready for the next checkout step.
        </p>
      ) : null}
    </form>
  );
}

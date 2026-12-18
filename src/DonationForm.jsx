
import { useState } from "react";
import { supabase } from "./supabaseClient";

function DonationForm({ onBack }) {
  const [foodName, setFoodName] = useState("");
  const [category, setCategory] = useState("Cooked Meals");
  const [description, setDescription] = useState("");
  const [quantity, setQuantity] = useState("");
  const [unit, setUnit] = useState("packets");
  const [preparedAt, setPreparedAt] = useState("");
  const [pickupDeadline, setPickupDeadline] = useState("");
  const [pickupAddress, setPickupAddress] = useState("");
  const [storageInstructions, setStorageInstructions] = useState("");
  const [allergens, setAllergens] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setLoading(true);
    setMessage("Saving your donation...");

    try {
      const { data: userData, error: userError } =
        await supabase.auth.getUser();

      if (userError || !userData.user) {
        throw new Error("Please login again.");
      }

      const { data, error } = await supabase
        .from("donations")
        .insert({
          donor_id: userData.user.id,
          food_name: foodName,
          category: category,
          description: description,
          quantity_total: Number(quantity),
          quantity_available: Number(quantity),
          unit: unit,
          prepared_at: new Date(preparedAt).toISOString(),
          pickup_deadline: new Date(pickupDeadline).toISOString(),
          pickup_address: pickupAddress,
          storage_instructions: storageInstructions,
          allergens: allergens,
          status: "available",
        })
        .select()
        .single();

      if (error) {
        throw error;
      }

      console.log("DONATION SAVED:", data);
      setMessage("Donation successfully saved!");

      setFoodName("");
      setCategory("Cooked Meals");
      setDescription("");
      setQuantity("");
      setUnit("packets");
      setPreparedAt("");
      setPickupDeadline("");
      setPickupAddress("");
      setStorageInstructions("");
      setAllergens("");
    } catch (error) {
      console.error("DONATION ERROR:", error);
      setMessage(error.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="auth-container">
      <form className="auth-form" onSubmit={handleSubmit}>
        <button
          type="button"
          className="back-btn"
          onClick={onBack}
        >
          ← Back to Dashboard
        </button>

        <h2>Add Food Donation</h2>
        <p>Share surplus food with someone who needs it.</p>

        <input
          type="text"
          placeholder="Food Name"
          value={foodName}
          onChange={(e) => setFoodName(e.target.value)}
          required
        />

        <select
          value={category}
          onChange={(e) => setCategory(e.target.value)}
        >
          <option>Cooked Meals</option>
          <option>Groceries</option>
          <option>Fruits & Vegetables</option>
          <option>Bakery</option>
          <option>Other</option>
        </select>

        <textarea
          placeholder="Food Description"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
        />

        <input
          type="number"
          placeholder="Quantity"
          min="1"
          value={quantity}
          onChange={(e) => setQuantity(e.target.value)}
          required
        />

        <select
          value={unit}
          onChange={(e) => setUnit(e.target.value)}
        >
          <option value="packets">Packets</option>
          <option value="plates">Plates</option>
          <option value="kg">Kilograms</option>
          <option value="litres">Litres</option>
          <option value="boxes">Boxes</option>
        </select>

        <label>Prepared Date and Time</label>
        <input
          type="datetime-local"
          value={preparedAt}
          onChange={(e) => setPreparedAt(e.target.value)}
          required
        />

        <label>Pickup Deadline</label>
        <input
          type="datetime-local"
          value={pickupDeadline}
          onChange={(e) => setPickupDeadline(e.target.value)}
          required
        />

        <input
          type="text"
          placeholder="Pickup Address"
          value={pickupAddress}
          onChange={(e) => setPickupAddress(e.target.value)}
          required
        />

        <textarea
          placeholder="Storage Instructions (optional)"
          value={storageInstructions}
          onChange={(e) => setStorageInstructions(e.target.value)}
        />

        <input
          type="text"
          placeholder="Allergens (optional)"
          value={allergens}
          onChange={(e) => setAllergens(e.target.value)}
        />

        <button type="submit" disabled={loading}>
          {loading ? "Saving..." : "Submit Donation"}
        </button>

        {message && <p className="auth-message">{message}</p>}
      </form>
    </div>
  );
}

export default DonationForm;


import { useEffect, useState } from "react";
import Auth from "./Auth";
import DonationForm from "./DonationForm";
import { supabase } from "./supabaseClient";
import "./App.css";

function App() {
  const [showAuth, setShowAuth] = useState(false);
  const [userRole, setUserRole] = useState(null);
  const [showDonationForm, setShowDonationForm] = useState(false);
  const [isRecovery, setIsRecovery] = useState(false);

  const [donations, setDonations] = useState([]);
  const [loadingDonations, setLoadingDonations] = useState(false);
  const [donationError, setDonationError] = useState("");

  const [availableDonations, setAvailableDonations] = useState([]);
  const [loadingAvailable, setLoadingAvailable] = useState(false);

  const [requestQuantities, setRequestQuantities] = useState({});
  const [requestMessages, setRequestMessages] = useState({});
  const [requesting, setRequesting] = useState({});

  // Donor requests
  const [foodRequests, setFoodRequests] = useState([]);
  const [loadingRequests, setLoadingRequests] = useState(false);
  const [requestActionLoading, setRequestActionLoading] = useState({});
  const [requestActionMessages, setRequestActionMessages] = useState("");

  // Receiver's own requests
  const [myRequests, setMyRequests] = useState([]);
  const [loadingMyRequests, setLoadingMyRequests] = useState(false);
  const [myRequestsError, setMyRequestsError] = useState("");

  // Two-party food collection confirmation
  const [collectionConfirmations, setCollectionConfirmations] = useState({});
  const [collectionLoading, setCollectionLoading] = useState({});
  const [collectionMessages, setCollectionMessages] = useState({});

  // Password recovery detection
  useEffect(() => {
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event) => {
      if (event === "PASSWORD_RECOVERY") {
        setIsRecovery(true);
        setShowAuth(true);
        setUserRole(null);
        setShowDonationForm(false);
      }
    });

    return () => subscription.unsubscribe();
  }, []);

  // Fetch donor donations
  async function fetchDonations() {
    setLoadingDonations(true);
    setDonationError("");

    const { data: userData, error: userError } =
      await supabase.auth.getUser();

    if (userError || !userData.user) {
      setDonationError("Unable to identify logged-in user.");
      setLoadingDonations(false);
      return;
    }

    const { data, error } = await supabase
      .from("donations")
      .select("*")
      .eq("donor_id", userData.user.id)
      .order("created_at", { ascending: false });

    if (error) {
      setDonationError(error.message);
    } else {
      setDonations(data || []);
    }

    setLoadingDonations(false);
  }

  useEffect(() => {
    if (userRole !== "donor" || showDonationForm) return;
    fetchDonations();
  }, [userRole, showDonationForm]);

  // Fetch requests received for this donor's donations
  async function fetchFoodRequests() {
    setLoadingRequests(true);
    setRequestActionMessages("");

    const { data: userData, error: userError } =
      await supabase.auth.getUser();

    if (userError || !userData.user) {
      setRequestActionMessages("Please log in again.");
      setLoadingRequests(false);
      return;
    }

    const { data: donorDonations, error: donationsError } = await supabase
      .from("donations")
      .select("id, food_name, unit")
      .eq("donor_id", userData.user.id);

    if (donationsError) {
      setRequestActionMessages(donationsError.message);
      setLoadingRequests(false);
      return;
    }

    const donationIds = (donorDonations || []).map((item) => item.id);

    if (donationIds.length === 0) {
      setFoodRequests([]);
      setCollectionConfirmations({});
      setLoadingRequests(false);
      return;
    }

    const { data: requests, error: requestsError } = await supabase
      .from("donation_requests")
      .select("*")
      .in("donation_id", donationIds)
      .order("created_at", { ascending: false });

    if (requestsError) {
      setRequestActionMessages(requestsError.message);
      setLoadingRequests(false);
      return;
    }

    const donationMap = Object.fromEntries(
      donorDonations.map((item) => [item.id, item])
    );

    const enrichedRequests = (requests || []).map((request) => ({
      ...request,
      request_id: request.id,
      food_name: donationMap[request.donation_id]?.food_name || "Food donation",
      unit: donationMap[request.donation_id]?.unit || "packets",
    }));

    setFoodRequests(enrichedRequests);

    const requestIds = enrichedRequests.map((request) => request.id);
    if (requestIds.length > 0) {
      const { data: confirmations, error: confirmationsError } = await supabase
        .from("collection_confirmations")
        .select("request_id, donor_confirmed, receiver_confirmed, confirmed_at")
        .in("request_id", requestIds);

      if (confirmationsError) {
        console.error("COLLECTION CONFIRMATIONS ERROR:", confirmationsError);
      } else {
        const confirmationMap = {};
        (confirmations || []).forEach((item) => {
          confirmationMap[item.request_id] = item;
        });
        setCollectionConfirmations((prev) => ({
          ...prev,
          ...confirmationMap,
        }));
      }
    }

    setLoadingRequests(false);
  }

  useEffect(() => {
    if (userRole !== "donor") return;
    fetchFoodRequests();
  }, [userRole]);

  // Fetch available food for receivers
  async function fetchAvailableDonations() {
    setLoadingAvailable(true);

    const { data, error } = await supabase
      .from("donations")
      .select("*")
      .eq("status", "available")
      .gt("quantity_available", 0)
      .order("created_at", { ascending: false });

    if (error) {
      console.error("RECEIVER DONATIONS ERROR:", error);
    } else {
      setAvailableDonations(data || []);
    }

    setLoadingAvailable(false);
  }

  useEffect(() => {
    if (userRole !== "receiver") return;
    fetchAvailableDonations();
  }, [userRole]);

  // Fetch requests made by the receiver
  async function fetchMyRequests() {
    setLoadingMyRequests(true);
    setMyRequestsError("");

    const { data, error } = await supabase.rpc(
      "get_receiver_food_requests"
    );

    if (error) {
      console.error("MY REQUESTS ERROR:", error);
      setMyRequestsError(error.message);
    } else {
      setMyRequests(data || []);

      const requestIds = (data || []).map((request) => request.request_id);
      if (requestIds.length > 0) {
        const { data: confirmations, error: confirmationsError } =
          await supabase
            .from("collection_confirmations")
            .select("request_id, donor_confirmed, receiver_confirmed, confirmed_at")
            .in("request_id", requestIds);

        if (confirmationsError) {
          console.error("COLLECTION CONFIRMATIONS ERROR:", confirmationsError);
        } else {
          const confirmationMap = {};
          (confirmations || []).forEach((item) => {
            confirmationMap[item.request_id] = item;
          });
          setCollectionConfirmations((prev) => ({
            ...prev,
            ...confirmationMap,
          }));
        }
      }
    }

    setLoadingMyRequests(false);
  }

  useEffect(() => {
    if (userRole !== "receiver") return;
    fetchMyRequests();
  }, [userRole]);

  // Submit a food request
  async function handleFoodRequest(donationId) {
    const quantity = Number(requestQuantities[donationId]);

    if (!Number.isInteger(quantity) || quantity <= 0) {
      setRequestMessages((prev) => ({
        ...prev,
        [donationId]: "Please enter a valid whole-number quantity.",
      }));
      return;
    }

    const donation = availableDonations.find(
      (item) => item.id === donationId
    );

    if (!donation || quantity > donation.quantity_available) {
      setRequestMessages((prev) => ({
        ...prev,
        [donationId]: "Requested quantity exceeds available food.",
      }));
      return;
    }

    setRequesting((prev) => ({
      ...prev,
      [donationId]: true,
    }));

    setRequestMessages((prev) => ({
      ...prev,
      [donationId]: "",
    }));

    const { data: userData, error: userError } =
      await supabase.auth.getUser();

    if (userError || !userData.user) {
      setRequestMessages((prev) => ({
        ...prev,
        [donationId]: "Please log in again.",
      }));

      setRequesting((prev) => ({
        ...prev,
        [donationId]: false,
      }));
      return;
    }

    const { data: existingRequest, error: checkError } =
      await supabase
        .from("donation_requests")
        .select("id")
        .eq("donation_id", donationId)
        .eq("receiver_id", userData.user.id)
        .eq("status", "pending")
        .limit(1);

    if (checkError) {
      setRequestMessages((prev) => ({
        ...prev,
        [donationId]: checkError.message,
      }));

      setRequesting((prev) => ({
        ...prev,
        [donationId]: false,
      }));
      return;
    }

    if (existingRequest && existingRequest.length > 0) {
      setRequestMessages((prev) => ({
        ...prev,
        [donationId]: "You already have a pending request for this food.",
      }));

      setRequesting((prev) => ({
        ...prev,
        [donationId]: false,
      }));
      return;
    }

    const { error } = await supabase
      .from("donation_requests")
      .insert({
        donation_id: donationId,
        receiver_id: userData.user.id,
        requested_quantity: quantity,
        status: "pending",
      });

    if (error) {
      setRequestMessages((prev) => ({
        ...prev,
        [donationId]: error.message,
      }));
    } else {
      setRequestMessages((prev) => ({
        ...prev,
        [donationId]: "Food request submitted successfully!",
      }));

      setRequestQuantities((prev) => ({
        ...prev,
        [donationId]: "",
      }));

      // Refresh receiver's request history
      await fetchMyRequests();
    }

    setRequesting((prev) => ({
      ...prev,
      [donationId]: false,
    }));
  }

  // Approve request
  async function handleApproveRequest(request) {
    const confirmed = window.confirm(
      `Approve ${request.requested_quantity} ${request.unit} of ${request.food_name}?`
    );

    if (!confirmed) return;

    setRequestActionLoading((prev) => ({
      ...prev,
      [request.request_id]: true,
    }));

    setRequestActionMessages("");

    const { data, error } = await supabase.rpc(
      "approve_donation_request",
      {
        p_request_id: request.request_id,
      }
    );

    if (error) {
      setRequestActionMessages(error.message);
    } else {
      setRequestActionMessages(
        data || "Request approved successfully!"
      );

      await Promise.all([
        fetchFoodRequests(),
        fetchDonations(),
      ]);
    }

    setRequestActionLoading((prev) => ({
      ...prev,
      [request.request_id]: false,
    }));
  }

  // Reject request
  async function handleRejectRequest(request) {
    const confirmed = window.confirm(
      `Are you sure you want to reject the request for ${request.food_name}?`
    );

    if (!confirmed) return;

    setRequestActionLoading((prev) => ({
      ...prev,
      [request.request_id]: true,
    }));

    setRequestActionMessages("");

    const { data, error } = await supabase.rpc(
      "reject_donation_request",
      {
        p_request_id: request.request_id,
      }
    );

    if (error) {
      setRequestActionMessages(error.message);
    } else {
      setRequestActionMessages(
        data || "Request rejected successfully!"
      );

      await fetchFoodRequests();
    }

    setRequestActionLoading((prev) => ({
      ...prev,
      [request.request_id]: false,
    }));
  }

  // Confirm food handover / collection. The database function records
  // the current participant's confirmation and marks the request collected
  // only after both donor and receiver have confirmed.
  async function handleConfirmCollection(request) {
    const requestId = request.request_id || request.id;
    const roleLabel = userRole === "donor" ? "handover" : "collection";
    const confirmed = window.confirm(
      `Confirm that the food ${roleLabel} has taken place?`
    );

    if (!confirmed) return;

    setCollectionLoading((prev) => ({ ...prev, [requestId]: true }));
    setCollectionMessages((prev) => ({ ...prev, [requestId]: "" }));

    const { data, error } = await supabase.rpc(
      "confirm_food_collection",
      { p_request_id: requestId }
    );

    if (error) {
      setCollectionMessages((prev) => ({
        ...prev,
        [requestId]: error.message,
      }));
    } else {
      setCollectionMessages((prev) => ({
        ...prev,
        [requestId]: data || "Confirmation recorded successfully.",
      }));

      if (userRole === "donor") {
        await fetchFoodRequests();
      } else {
        await fetchMyRequests();
      }
    }

    setCollectionLoading((prev) => ({ ...prev, [requestId]: false }));
  }

  // Logout
  async function handleLogout() {
    const { error } = await supabase.auth.signOut();

    if (error) {
      alert(error.message);
    } else {
      setUserRole(null);
      setDonations([]);
      setAvailableDonations([]);
      setFoodRequests([]);
      setMyRequests([]);
      setRequestMessages({});
      setRequestActionMessages("");
      setMyRequestsError("");
      setCollectionConfirmations({});
      setCollectionLoading({});
      setCollectionMessages({});
      setShowAuth(false);
      setShowDonationForm(false);
    }
  }

  // Password recovery screen
  if (isRecovery) {
    return (
      <Auth
        isRecovery={true}
        onRecoveryComplete={() => {
          setIsRecovery(false);
          setShowAuth(false);
        }}
        onBack={() => {
          setIsRecovery(false);
          setShowAuth(false);
        }}
      />
    );
  }

  // Donation form
  if (showDonationForm) {
    return (
      <DonationForm
        onBack={() => setShowDonationForm(false)}
      />
    );
  }

  // Dashboards
  if (userRole) {
    return (
      <div className="app">
        <nav className="navbar">
          <h2 className="logo">
            Share<span>Plate.</span>
          </h2>

          <button className="login-btn" onClick={handleLogout}>
            Logout
          </button>
        </nav>

        <main className="hero">
          <div className="hero-content">
            <span className="tagline">WELCOME TO SHAREPLATE</span>

            <h1>
              {userRole === "donor"
                ? "Donor Dashboard"
                : "Receiver Dashboard"}
            </h1>

            <p>
              {userRole === "donor"
                ? "Share surplus food and make a difference in your community."
                : "Discover available food donations in your community."}
            </p>

            {userRole === "donor" && (
              <button
                className="primary-btn"
                onClick={() => setShowDonationForm(true)}
              >
                Add Food Donation →
              </button>
            )}
          </div>
        </main>

        {/* Statistics */}
        <section className="stats-grid">
          {userRole === "donor" && (
            <>
              <div className="stat-card">
                <span>Total Donations</span>
                <h2>{donations.length}</h2>
              </div>

              <div className="stat-card">
                <span>Available Listings</span>
                <h2>
                  {donations.filter(
                    (d) => d.status === "available"
                  ).length}
                </h2>
              </div>

              <div className="stat-card">
                <span>Remaining Packets</span>
                <h2>
                  {donations.reduce(
                    (total, d) =>
                      total + Number(d.quantity_available || 0),
                    0
                  )}
                </h2>
              </div>
            </>
          )}

          {userRole === "receiver" && (
            <>
              <div className="stat-card">
                <span>Available Food Listings</span>
                <h2>{availableDonations.length}</h2>
              </div>

              <div className="stat-card">
                <span>Total Available Packets</span>
                <h2>
                  {availableDonations.reduce(
                    (total, d) =>
                      total + Number(d.quantity_available || 0),
                    0
                  )}
                </h2>
              </div>

              <div className="stat-card">
                <span>Food Categories</span>
                <h2>
                  {
                    new Set(
                      availableDonations.map((d) => d.category)
                    ).size
                  }
                </h2>
              </div>
            </>
          )}
        </section>

        {/* Donor dashboard */}
        {userRole === "donor" && (
          <>
            <section style={{ padding: "30px 8%" }}>
              <h2>My Donations</h2>

              {loadingDonations && <p>Loading your donations...</p>}

              {donationError && (
                <p style={{ color: "red" }}>{donationError}</p>
              )}

              {!loadingDonations &&
                !donationError &&
                donations.length === 0 && (
                  <p>You haven't added any donations yet.</p>
                )}

              <div
                style={{
                  display: "grid",
                  gridTemplateColumns:
                    "repeat(auto-fit, minmax(240px, 1fr))",
                  gap: "20px",
                  marginTop: "20px",
                }}
              >
                {donations.map((donation) => (
                  <div key={donation.id}>
                    <h3>{donation.food_name}</h3>
                    <p>Category: {donation.category}</p>
                    <p>
                      Quantity: {donation.quantity_available}{" "}
                      {donation.unit}
                    </p>
                    <p>Status: {donation.status}</p>
                    <p>
                      Pickup Deadline:{" "}
                      {new Date(
                        donation.pickup_deadline
                      ).toLocaleString()}
                    </p>
                  </div>
                ))}
              </div>
            </section>

            {/* Incoming requests */}
            <section style={{ padding: "30px 8%" }}>
              <h2>Incoming Food Requests</h2>

              <p>
                Review requests from food receivers and approve or reject them.
              </p>

              <button
                className="request-btn"
                style={{ maxWidth: "200px" }}
                onClick={() => {
                  fetchFoodRequests();
                  fetchDonations();
                }}
                disabled={loadingRequests}
              >
                {loadingRequests ? "Refreshing..." : "Refresh Requests"}
              </button>

              {requestActionMessages && (
                <p className="request-message">
                  {requestActionMessages}
                </p>
              )}

              {loadingRequests && (
                <p>Loading incoming requests...</p>
              )}

              {!loadingRequests && foodRequests.length === 0 && (
                <p style={{ marginTop: "20px" }}>
                  No food requests have been received yet.
                </p>
              )}

              <div
                style={{
                  display: "grid",
                  gridTemplateColumns:
                    "repeat(auto-fit, minmax(250px, 1fr))",
                  gap: "20px",
                  marginTop: "20px",
                }}
              >
                {foodRequests.map((request) => {
                  const status = String(request.status || "").toLowerCase();
                  const confirmation =
                    collectionConfirmations[request.request_id] || {};
                  const isBusy = collectionLoading[request.request_id];

                  return (
                    <div
                      key={request.request_id}
                      style={{
                        background: "#ffffff",
                        padding: "22px",
                        borderRadius: "14px",
                        boxShadow: "0 4px 16px rgba(0,0,0,0.07)",
                        border: "1px solid #dcebe0",
                      }}
                    >
                      <h3>{request.food_name}</h3>
                      <p><strong>Requested Quantity:</strong> {request.requested_quantity} {request.unit}</p>
                      <p><strong>Requested On:</strong> {new Date(request.created_at).toLocaleString()}</p>
                      <p>
                        <strong>Status:</strong>{" "}
                        <span style={{ textTransform: "capitalize" }}>{status}</span>
                      </p>

                      {status === "pending" && (
                        <>
                          <button
                            className="request-btn"
                            onClick={() => handleApproveRequest(request)}
                            disabled={requestActionLoading[request.request_id]}
                            style={{ background: "#218c53", marginTop: "15px" }}
                          >
                            {requestActionLoading[request.request_id] ? "Please wait..." : "Approve Request"}
                          </button>
                          <button
                            className="request-btn"
                            onClick={() => handleRejectRequest(request)}
                            disabled={requestActionLoading[request.request_id]}
                            style={{ background: "#c0392b", marginTop: "10px" }}
                          >
                            Reject Request
                          </button>
                        </>
                      )}

                      {status === "approved" && (
                        <div style={{ marginTop: "15px" }}>
                          <p><strong>Donor confirmation:</strong> {confirmation.donor_confirmed ? "Confirmed" : "Waiting"}</p>
                          <p><strong>Receiver confirmation:</strong> {confirmation.receiver_confirmed ? "Confirmed" : "Waiting"}</p>
                          <button
                            className="request-btn"
                            onClick={() => handleConfirmCollection(request)}
                            disabled={isBusy || confirmation.donor_confirmed}
                            style={{ background: "#218c53" }}
                          >
                            {isBusy ? "Saving..." : confirmation.donor_confirmed ? "Handover Confirmed" : "Confirm Handover"}
                          </button>
                        </div>
                      )}

                      {status === "collected" && (
                        <p style={{ color: "#218c53", fontWeight: "bold", marginTop: "12px" }}>
                          Food collection confirmed by both participants.
                        </p>
                      )}

                      {status === "rejected" && (
                        <p style={{ color: "#c0392b", marginTop: "12px" }}>
                          This request was rejected.
                        </p>
                      )}

                      {collectionMessages[request.request_id] && (
                        <p className="request-message">
                          {collectionMessages[request.request_id]}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          </>
        )}

        {/* Receiver dashboard */}
        {userRole === "receiver" && (
          <>
            <section style={{ padding: "30px 8%" }}>
              <h2>Available Food Donations</h2>

              <p>
                Find fresh food shared by generous donors in your community.
              </p>

              {loadingAvailable && <p>Loading available food...</p>}

              {!loadingAvailable &&
                availableDonations.length === 0 && (
                  <p>No food donations are currently available.</p>
                )}

              <div
                style={{
                  display: "grid",
                  gridTemplateColumns:
                    "repeat(auto-fit, minmax(240px, 1fr))",
                  gap: "20px",
                  marginTop: "20px",
                }}
              >
                {availableDonations.map((donation) => (
                  <div key={donation.id}>
                    <h3>{donation.food_name}</h3>

                    <p>Category: {donation.category}</p>
                    <p>{donation.description}</p>

                    <p>
                      Available Quantity: {donation.quantity_available}{" "}
                      {donation.unit}
                    </p>

                    <p>Status: {donation.status}</p>

                    <p>
                      Pickup Deadline:{" "}
                      {new Date(
                        donation.pickup_deadline
                      ).toLocaleString()}
                    </p>

                    <p>Pickup Address: {donation.pickup_address}</p>

                    <input
                      type="number"
                      min="1"
                      max={donation.quantity_available}
                      step="1"
                      placeholder={`Quantity (${donation.unit})`}
                      value={requestQuantities[donation.id] || ""}
                      onChange={(e) =>
                        setRequestQuantities((prev) => ({
                          ...prev,
                          [donation.id]: e.target.value,
                        }))
                      }
                    />

                    <button
                      className="request-btn"
                      onClick={() => handleFoodRequest(donation.id)}
                      disabled={requesting[donation.id]}
                    >
                      {requesting[donation.id]
                        ? "Submitting..."
                        : "Request Food"}
                    </button>

                    {requestMessages[donation.id] && (
                      <p className="request-message">
                        {requestMessages[donation.id]}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </section>

            {/* Receiver: My Requests */}
            <section style={{ padding: "30px 8%" }}>
              <h2>My Requests</h2>

              <p>
                Track the food requests you have submitted.
              </p>

              <button
                className="request-btn"
                style={{ maxWidth: "200px" }}
                onClick={() => fetchMyRequests()}
                disabled={loadingMyRequests}
              >
                {loadingMyRequests ? "Refreshing..." : "Refresh My Requests"}
              </button>

              {myRequestsError && (
                <p style={{ color: "red", marginTop: "15px" }}>
                  {myRequestsError}
                </p>
              )}

              {loadingMyRequests && (
                <p>Loading your requests...</p>
              )}

              {!loadingMyRequests &&
                !myRequestsError &&
                myRequests.length === 0 && (
                  <p style={{ marginTop: "20px" }}>
                    You haven't submitted any food requests yet.
                  </p>
                )}

              <div
                style={{
                  display: "grid",
                  gridTemplateColumns:
                    "repeat(auto-fit, minmax(250px, 1fr))",
                  gap: "20px",
                  marginTop: "20px",
                }}
              >
                {myRequests.map((request) => {
                  const statusColor =
                    request.status === "approved"
                      ? "#218c53"
                      : request.status === "rejected"
                      ? "#c0392b"
                      : "#d18b16";

                  return (
                    <div
                      key={request.request_id}
                      style={{
                        background: "#ffffff",
                        padding: "22px",
                        borderRadius: "14px",
                        boxShadow: "0 4px 16px rgba(0,0,0,0.07)",
                        border: "1px solid #dcebe0",
                      }}
                    >
                      <h3>{request.food_name}</h3>

                      <p>
                        <strong>Requested Quantity:</strong>{" "}
                        {request.requested_quantity} {request.unit}
                      </p>

                      <p>
                        <strong>Requested On:</strong>{" "}
                        {new Date(
                          request.created_at
                        ).toLocaleString()}
                      </p>

                      <p>
                        <strong>Last Updated:</strong>{" "}
                        {new Date(
                          request.updated_at || request.created_at
                        ).toLocaleString()}
                      </p>

                      <p>
                        <strong>Status:</strong>{" "}
                        <span
                          style={{
                            color: statusColor,
                            fontWeight: "bold",
                            textTransform: "capitalize",
                          }}
                        >
                          {request.status}
                        </span>
                      </p>

                      {request.status === "approved" && (
                        <div style={{ marginTop: "12px" }}>
                          <p style={{ color: "#218c53" }}>
                            Your food request has been approved!
                          </p>
                          <p>
                            <strong>Donor confirmation:</strong>{" "}
                            {collectionConfirmations[request.request_id]?.donor_confirmed
                              ? "Confirmed"
                              : "Waiting"}
                          </p>
                          <p>
                            <strong>Your confirmation:</strong>{" "}
                            {collectionConfirmations[request.request_id]?.receiver_confirmed
                              ? "Confirmed"
                              : "Waiting"}
                          </p>
                          <button
                            className="request-btn"
                            onClick={() => handleConfirmCollection(request)}
                            disabled={
                              collectionLoading[request.request_id] ||
                              collectionConfirmations[request.request_id]?.receiver_confirmed
                            }
                            style={{ background: "#218c53" }}
                          >
                            {collectionLoading[request.request_id]
                              ? "Saving..."
                              : collectionConfirmations[request.request_id]?.receiver_confirmed
                              ? "Collection Confirmed"
                              : "Confirm Collection"}
                          </button>
                        </div>
                      )}

                      {request.status === "collected" && (
                        <p style={{ color: "#218c53", fontWeight: "bold" }}>
                          Food collection completed! Both participants confirmed.
                        </p>
                      )}

                      {collectionMessages[request.request_id] && (
                        <p className="request-message">
                          {collectionMessages[request.request_id]}
                        </p>
                      )}

                      {request.status === "rejected" && (
                        <p style={{ color: "#c0392b" }}>
                          Your food request was rejected.
                        </p>
                      )}

                      {request.status === "pending" && (
                        <p style={{ color: "#d18b16" }}>
                          Waiting for donor approval.
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          </>
        )}
      </div>
    );
  }

  // Login and signup
  if (showAuth) {
    return (
      <Auth
        onBack={() => setShowAuth(false)}
        onLoginSuccess={(role) => {
          setUserRole(role);
          setShowAuth(false);
        }}
      />
    );
  }

  // Homepage
  return (
    <div className="app">
      <nav className="navbar">
        <h2 className="logo">
          Share<span>Plate.</span>
        </h2>

        <div className="nav-links">
          <a href="#home">Home</a>
          <a href="#about">About</a>
          <a href="#how">How it works</a>
        </div>

        <button
          className="login-btn"
          onClick={() => setShowAuth(true)}
        >
          Login
        </button>
      </nav>

      <main className="hero" id="home">
        <div className="hero-content">
          <span className="tagline">FOOD SHARING. REAL IMPACT.</span>

          <h1>
            Good food deserves
            <span> a second chance.</span>
          </h1>

          <p>
            Connect surplus food with people who need it.
            Reduce food waste and create a better tomorrow.
          </p>

          <div className="hero-buttons">
            <button
              className="primary-btn"
              onClick={() => setShowAuth(true)}
            >
              Donate Food →
            </button>

            <button
              className="secondary-btn"
              onClick={() => setShowAuth(true)}
            >
              Find Food →
            </button>
          </div>

          <div className="impact">
            <div>
              <strong>Share</strong>
              <small>More food</small>
            </div>

            <div>
              <strong>Waste</strong>
              <small>Less food</small>
            </div>

            <div>
              <strong>Build</strong>
              <small>Stronger communities</small>
            </div>
          </div>
        </div>

        <div className="hero-image">
          <img
            src="https://images.unsplash.com/photo-1547592180-85f173990554?w=900"
            alt="Fresh and healthy food"
          />

          <div className="image-note">
            <span>♥</span> Every meal makes a difference.
          </div>
        </div>
      </main>
    </div>
  );
}

export default App;

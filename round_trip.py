"""
One complete tool-use round trip for the Order Support Assistant.
One question, one tool, one hardcoded data source. No database, no network
beyond the single call to the Claude API.
"""

import json
import anthropic

client = anthropic.Anthropic()  # reads ANTHROPIC_API_KEY from the environment

MODEL = "claude-opus-5"

# --- Hardcoded data source (stands in for the retailer's order database) ---
ORDERS = {
    "ORD-1042": {
        "status": "In Transit",
        "tracking_number": "1Z999AA10123456784",
        "estimated_delivery": "2026-08-28",
    },
    "ORD-7731": {
        "status": "Delivered",
        "tracking_number": "1Z999AA10987654321",
        "estimated_delivery": "2026-08-20",
    },
}


def get_order_status(order_id: str) -> dict:
    """MY function — the thing that actually knows how to look up an order."""
    return ORDERS.get(order_id, {"error": f"No order found with ID '{order_id}'"})


# --- Tool schema handed to the model ---
TOOLS = [
    {
        "name": "get_order_status",
        "description": (
            "Look up the current status, tracking number, and estimated "
            "delivery date for a customer order, given the order ID."
        ),
        "input_schema": {
            "type": "object",
            "properties": {
                "order_id": {
                    "type": "string",
                    "description": "The order ID as given by the customer, e.g. 'ORD-1042'.",
                }
            },
            "required": ["order_id"],
        },
    }
]


def header(label: str) -> None:
    print(f"\n{'=' * 60}\n{label}\n{'=' * 60}")


def main() -> None:
    user_question = "Hi, can you tell me the status of order ORD-1042?"

    messages = [{"role": "user", "content": user_question}]

    # (1) The request I sent
    header("(1) REQUEST SENT")
    request_payload = {
        "model": MODEL,
        "max_tokens": 1024,
        "tools": TOOLS,
        "messages": messages,
    }
    print(json.dumps(request_payload, indent=2))

    response = client.messages.create(**request_payload)

    # (2) stop_reason that came back
    header("(2) STOP_REASON")
    print(response.stop_reason)

    # (3) The tool_use block, including the arguments the model filled in
    tool_use_block = next(b for b in response.content if b.type == "tool_use")
    header("(3) TOOL_USE BLOCK")
    print(f"id:    {tool_use_block.id}")
    print(f"name:  {tool_use_block.name}")
    print(f"input: {json.dumps(tool_use_block.input)}")

    # (4) The line where MY function executes
    header("(4) EXECUTING MY FUNCTION")
    print(f">>> get_order_status(order_id={tool_use_block.input['order_id']!r})")
    order_result = get_order_status(**tool_use_block.input)
    print(f"    returned: {json.dumps(order_result)}")

    # (5) The tool_result I send back
    tool_result_message = {
        "role": "user",
        "content": [
            {
                "type": "tool_result",
                "tool_use_id": tool_use_block.id,
                "content": json.dumps(order_result),
            }
        ],
    }
    header("(5) TOOL_RESULT SENT BACK")
    print(json.dumps(tool_result_message, indent=2))

    messages.append({"role": "assistant", "content": response.content})
    messages.append(tool_result_message)

    final_response = client.messages.create(
        model=MODEL,
        max_tokens=1024,
        tools=TOOLS,
        messages=messages,
    )

    # (6) The final answer
    header("(6) FINAL ANSWER")
    final_text = next(b.text for b in final_response.content if b.type == "text")
    print(final_text)


if __name__ == "__main__":
    main()

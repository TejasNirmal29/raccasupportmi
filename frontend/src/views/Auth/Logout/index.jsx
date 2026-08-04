import React, { useEffect } from "react";
import { useDispatch } from "react-redux";
import authSlice from "@redux/features/auth/slice";
import Services from "@services";
import Loading from "@components/Loading";
import { Flex } from "antd";
import Wrapper from "@components/Wrapper";

function Logout() {
  const dispatch = useDispatch();
  const AuthActions = authSlice.actions;

  useEffect(() => {
    let cancelled = false;
    const run = async () => {
      try {
        await Services.logout();
      } catch {
        /* still clear local session */
      } finally {
        if (!cancelled) {
          dispatch(AuthActions.logout());
        }
      }
    };
    void run();
    return () => {
      cancelled = true;
    };
  }, [dispatch]);

  return (
    <Flex
      align="center"
      justify="center"
      style={{ height: "100dvh", width: "100vw" }}
    >
      <Wrapper style={{ width: "fit-content", textAlign: "center" }}>
        <Loading />
        <br />
        See you again, Bye!
      </Wrapper>
    </Flex>
  );
}

export default Logout;
